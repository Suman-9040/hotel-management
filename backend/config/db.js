/**
 * MySQL connection pool (mysql2).
 * All queries throughout the app are executed via parameterized statements
 * using the pool below to prevent SQL injection.
 */
const mysql = require('mysql2');
const dotenv = require('dotenv');

dotenv.config();

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'hms_user',
  password: process.env.DB_PASSWORD || 'hms_password_2024',
  database: process.env.DB_NAME || 'hotel_management',
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10),
  queueLimit: 0,
  dateStrings: true,
  charset: 'utf8mb4',
});

/**
 * Promise wrapper around the pool. Usage:
 *   const rows = await db.query('SELECT ... WHERE id = ?', [id]);
 */
const query = (sql, params = []) =>
  new Promise((resolve, reject) => {
    pool.query(sql, params, (err, results) => {
      if (err) return reject(err);
      resolve(results);
    });
  });

/**
 * Execute a query inside a transaction. `fn` receives a `conn.query` style
 * executor and must return a promise. The transaction is committed on success
 * and rolled back on error.
 */
const transaction = async (fn) => {
  const conn = await pool.promise().getConnection();
  try {
    await conn.beginTransaction();
    const exec = (sql, params = []) =>
      conn.query(sql, params).then(([rows]) => rows);
    const result = await fn(exec);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

const testConnection = async () => {
  const rows = await query('SELECT 1 AS ok');
  return rows[0] && rows[0].ok === 1;
};

module.exports = { pool, query, transaction, testConnection };
