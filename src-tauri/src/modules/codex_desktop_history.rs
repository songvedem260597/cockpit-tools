//! Read-only fallback for a Windows desktop opened outside Cockpit (no CDP).
//! Never infer idle from missing data or resume turns from a previous process.
use super::ActiveDesktopThread;
use rusqlite::{Connection, OpenFlags};
use std::{path::Path, time::Duration};
use uuid::Uuid;

fn open(path: &Path) -> Option<Connection> {
    let db = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY).ok()?;
    db.busy_timeout(Duration::from_millis(200)).ok()?;
    Some(db)
}

pub(super) fn snapshot(
    home: &Path,
    started: i64,
    now: i64,
    countdown_ms: Option<i64>,
) -> Option<Vec<ActiveDesktopThread>> {
    if started <= 0 || now < started + 10 {
        return None;
    }
    let state = open(&home.join("state_5.sqlite"))?;
    let history = open(&home.join("thread_history_1.sqlite"))?;
    let mut query = state
        .prepare(
            "SELECT t.id, t.rollout_path, e.parent_thread_id, t.history_mode
         FROM threads t LEFT JOIN thread_spawn_edges e ON e.child_thread_id=t.id
         WHERE t.updated_at >= ?1 AND t.archived=0 AND t.originator='Codex Desktop'
         ORDER BY t.updated_at DESC LIMIT 129",
        )
        .ok()?;
    let mut latest = history
        .prepare(
            "SELECT t.turn_id,t.status,t.started_at,t.completed_at,p.next_rollout_byte_offset
         FROM thread_turns t JOIN thread_history_projection_state p ON p.thread_id=t.thread_id
         WHERE t.thread_id=?1 ORDER BY t.rollout_ordinal DESC LIMIT 1",
        )
        .ok()?;
    let mut rows = query.query([started]).ok()?;
    let mut active = Vec::new();
    let mut seen = 0;
    let mut current = false;
    let sessions = home.join("sessions").canonicalize().ok()?;
    while let Some(row) = rows.next().ok()? {
        seen += 1;
        if seen > 128 || row.get::<_, String>(3).ok()? != "paginated" {
            return None;
        }
        let id: String = row.get(0).ok()?;
        let thread_id = Uuid::parse_str(&id).ok()?;
        let parent = row
            .get::<_, Option<String>>(2)
            .ok()?
            .map(|s| Uuid::parse_str(&s))
            .transpose()
            .ok()?;
        let file = row.get::<_, String>(1).ok()?;
        let path = Path::new(&file);
        if !crate::modules::codex_quota_sync::in_sessions(home, path) {
            return None;
        }
        let path = path.canonicalize().ok()?;
        if !path.starts_with(&sessions) {
            return None;
        }
        // Paginated rollouts can fork into <thread>_<physical>.jsonl. The
        // projection and items belong to that file, but desktop resume still
        // addresses the logical thread. Never fall back to its older projection.
        let (logical, physical) =
            crate::modules::codex_history_projection_repair::rollout_file_ids(&path)?;
        if logical != id {
            return None;
        }
        let (turn, status, at, end, offset) = latest
            .query_row([&physical], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, i64>(2)?,
                    r.get::<_, Option<i64>>(3)?,
                    r.get::<_, u64>(4)?,
                ))
            })
            .ok()?;
        let meta = path.metadata().ok()?;
        if !meta.is_file() || offset == 0 || meta.len() != offset || at > now + 1 {
            return None;
        }
        if at < started {
            continue;
        }
        current = true;
        match status.as_str() {
            "completed" | "failed" | "interrupted" | "cancelled" | "canceled" => (),
            "inProgress" if end.is_none() => {
                Uuid::parse_str(&turn).ok()?;
                // History lacks the live approval flags. Require positive progress
                // during the countdown for every running turn and never infer
                // progress from an unfinished tool or a newly started turn.
                let after = countdown_ms.unwrap_or((now - 30) * 1000);
                if countdown_ms.is_some_and(|ms| at > ms / 1000) {
                    return None;
                }
                let progress: bool = history.query_row(
                    "SELECT EXISTS(SELECT 1 FROM thread_items
                     WHERE thread_id=?1 AND turn_id=?2 AND completed_at_ms>?3
                       AND item_type IN ('reasoning','agentMessage','commandExecution','fileChange','mcpToolCall'))
                     AND NOT EXISTS(SELECT 1 FROM thread_items
                     WHERE thread_id=?1 AND turn_id=?2 AND completed_at_ms IS NULL
                       AND item_type NOT IN ('reasoning','agentMessage','userMessage'))",
                    rusqlite::params![physical,turn,after], |r| r.get(0)
                ).ok()?;
                if !progress {
                    return None;
                }
                active.push(ActiveDesktopThread {
                    thread_id,
                    parent_thread_id: parent,
                    name: None,
                    turn: Some(turn),
                    waiting: false,
                });
            }
            _ => return None,
        }
    }
    current.then_some(active)
}
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn portless_desktop_requires_a_current_consistent_turn() {
        let dir = tempfile::tempdir().unwrap();
        let home = dir.path();
        let sessions = home.join("sessions");
        std::fs::create_dir(&sessions).unwrap();
        let id = Uuid::new_v4().to_string();
        let file = sessions.join(format!("rollout-2026-12-27T10-33-30-{id}.jsonl"));
        std::fs::write(&file, b"{}\n").unwrap();
        let turn = Uuid::new_v4().to_string();
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_secs() as i64;
        let started = now - 30;
        let read = || snapshot(home, started, now, None);
        assert!(read().is_none());
        let db = Connection::open(home.join("state_5.sqlite")).unwrap();
        db.execute_batch(
            "CREATE TABLE threads(id,rollout_path,history_mode,updated_at,archived,originator);
            CREATE TABLE thread_spawn_edges(child_thread_id,parent_thread_id);",
        )
        .unwrap();
        db.execute(
            "INSERT INTO threads VALUES(?1,?2,'paginated',?3,0,'Codex Desktop')",
            rusqlite::params![id, file.canonicalize().unwrap().to_str().unwrap(), now],
        )
        .unwrap();
        let history = Connection::open(home.join("thread_history_1.sqlite")).unwrap();
        history.execute_batch("CREATE TABLE thread_turns(thread_id,turn_id,status,started_at,completed_at,rollout_ordinal);
            CREATE TABLE thread_history_projection_state(thread_id,next_rollout_byte_offset);
            CREATE TABLE thread_items(thread_id,turn_id,completed_at_ms,item_type);").unwrap();
        history
            .execute(
                "INSERT INTO thread_history_projection_state VALUES(?1,3)",
                [&id],
            )
            .unwrap();
        assert!(read().is_none());
        history
            .execute(
                "INSERT INTO thread_turns VALUES(?1,?2,'inProgress',?3,NULL,1)",
                rusqlite::params![id, turn, started - 1],
            )
            .unwrap();
        assert!(read().is_none());
        history
            .execute("UPDATE thread_turns SET started_at=?1", [now - 5])
            .unwrap();
        assert!(read().is_none());
        history
            .execute(
                "INSERT INTO thread_items VALUES(?1,?2,?3,'reasoning')",
                rusqlite::params![id, turn, now * 1000 - 1000],
            )
            .unwrap();
        assert!(snapshot(home, started, now, Some(now * 1000)).is_none());
        assert!(snapshot(home, started, now, Some(now * 1000 - 2000)).is_some());
        history
            .execute(
                "INSERT INTO thread_items VALUES(?1,?2,NULL,'commandExecution')",
                rusqlite::params![id, turn],
            )
            .unwrap();
        assert!(read().is_none());
        history
            .execute("DELETE FROM thread_items WHERE completed_at_ms IS NULL", [])
            .unwrap();
        let threads = read().unwrap();
        assert_eq!(threads.len(), 1);
        assert_eq!(threads[0].turn.as_deref(), Some(turn.as_str()));
        assert!(snapshot(home, started, now + 100, None).is_none());
        history
            .execute("UPDATE thread_turns SET status='unrecognized'", [])
            .unwrap();
        assert!(read().is_none());
        history
            .execute(
                "UPDATE thread_turns SET status='failed',completed_at=?1",
                [now],
            )
            .unwrap();
        assert!(read().unwrap().is_empty());
        std::fs::write(&file, b"{}\n{}\n").unwrap();
        assert!(read().is_none());
    }

    #[test]
    fn rotated_rollout_uses_physical_history_but_resumes_logical_thread() {
        let dir = tempfile::tempdir().unwrap();
        let home = dir.path();
        let sessions = home.join("sessions");
        std::fs::create_dir(&sessions).unwrap();
        let id = Uuid::new_v4().to_string();
        let physical = Uuid::new_v4().to_string();
        let turn = Uuid::new_v4().to_string();
        let file = sessions.join(format!("rollout-2026-12-27T10-33-30-{id}_{physical}.jsonl"));
        std::fs::write(&file, b"{}\n").unwrap();
        let now = 1_798_342_450;
        let read = || snapshot(home, now - 100, now, None);
        let db = Connection::open(home.join("state_5.sqlite")).unwrap();
        db.execute_batch(
            "CREATE TABLE threads(id,rollout_path,history_mode,updated_at,archived,originator);
            CREATE TABLE thread_spawn_edges(child_thread_id,parent_thread_id);",
        )
        .unwrap();
        db.execute(
            "INSERT INTO threads VALUES(?1,?2,'paginated',?3,0,'Codex Desktop')",
            rusqlite::params![id, file.to_str().unwrap(), now],
        )
        .unwrap();
        let history = Connection::open(home.join("thread_history_1.sqlite")).unwrap();
        history.execute_batch("CREATE TABLE thread_turns(thread_id,turn_id,status,started_at,completed_at,rollout_ordinal);
            CREATE TABLE thread_history_projection_state(thread_id,next_rollout_byte_offset);
            CREATE TABLE thread_items(thread_id,turn_id,completed_at_ms,item_type);").unwrap();
        // A matching length on an obsolete file is not proof of an idle desktop.
        history
            .execute(
                "INSERT INTO thread_history_projection_state VALUES(?1,3)",
                [&id],
            )
            .unwrap();
        history
            .execute(
                "INSERT INTO thread_turns VALUES(?1,?2,'completed',?3,?4,1)",
                rusqlite::params![id, turn, now - 80, now - 62],
            )
            .unwrap();
        assert!(read().is_none());
        history
            .execute(
                "UPDATE thread_history_projection_state SET next_rollout_byte_offset=948602910",
                [],
            )
            .unwrap();
        history
            .execute(
                "INSERT INTO thread_history_projection_state VALUES(?1,3)",
                [&physical],
            )
            .unwrap();
        history
            .execute(
                "INSERT INTO thread_turns VALUES(?1,?2,'completed',?3,?4,1)",
                rusqlite::params![physical, turn, now - 39, now - 1],
            )
            .unwrap();
        assert!(read().unwrap().is_empty());
        history
            .execute(
                "UPDATE thread_turns SET status='inProgress',completed_at=NULL WHERE thread_id=?1",
                [&physical],
            )
            .unwrap();
        history
            .execute(
                "INSERT INTO thread_items VALUES(?1,?2,?3,'reasoning')",
                rusqlite::params![id, turn, now * 1000 - 1000],
            )
            .unwrap();
        assert!(read().is_none());
        history
            .execute("UPDATE thread_items SET thread_id=?1", [&physical])
            .unwrap();
        let running = snapshot(home, now - 100, now, Some(now * 1000 - 8000)).unwrap();
        assert_eq!(running.len(), 1);
        assert_eq!(running[0].thread_id.to_string(), id);
        assert_eq!(running[0].turn.as_deref(), Some(turn.as_str()));
        history
            .execute(
                "INSERT INTO thread_items VALUES(?1,?2,NULL,'commandExecution')",
                rusqlite::params![physical, turn],
            )
            .unwrap();
        assert!(read().is_none());
        history
            .execute("DELETE FROM thread_items WHERE completed_at_ms IS NULL", [])
            .unwrap();
        db.execute("UPDATE threads SET id=?1", [Uuid::new_v4().to_string()])
            .unwrap();
        assert!(read().is_none());
    }
}
