//UPSERT USER BY SUB
function createUserStore(pool) {
  return {
    // Identity is Google's stable `sub`; email, name and picture may change.
    async upsert({ sub, email, name, picture }) {
      const [result] = await pool.execute(
        `INSERT INTO users (google_sub, email, name, picture)
         VALUES (?, ?, ?, ?) AS new
         ON DUPLICATE KEY UPDATE
           id = LAST_INSERT_ID(users.id),
           email = new.email, name = new.name, picture = new.picture`,
        [sub, email, name ?? null, picture ?? null]
      );
      return { id: result.insertId };
    },
    async findById(id) {
      const [rows] = await pool.execute(
        'SELECT id, google_sub, email, name, picture, created_at FROM users WHERE id = ?',
        [id]
      );
      return rows[0] ?? null;
    },
  };
}

module.exports = { createUserStore };
