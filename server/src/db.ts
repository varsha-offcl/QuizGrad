import mysql, { Pool } from "mysql2/promise";
import dotenv from "dotenv";

dotenv.config();

const DB_HOST = process.env.DB_HOST || process.env.MYSQL_HOST || "127.0.0.1";
const DB_PORT = Number(process.env.DB_PORT || "3306");
const DB_USER = process.env.DB_USER || process.env.MYSQL_USER || "root";
const DB_PASSWORD = process.env.DB_PASSWORD || process.env.MYSQL_PASSWORD || "";
const DB_NAME = process.env.DB_NAME || process.env.MYSQL_DATABASE || "quizgrad";

let poolPromise: Promise<Pool> | null = null;

async function createPool(): Promise<Pool> {
	const port = Number(DB_PORT);

	// Ensure the database exists before creating the pool that targets it
	const connection = await mysql.createConnection({
		host: DB_HOST,
		port,
		user: DB_USER,
		password: DB_PASSWORD,
	});
	await connection.query(`CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\``);
	await connection.end();

	return mysql.createPool({
		host: DB_HOST,
		port,
		user: DB_USER,
		password: DB_PASSWORD,
		database: DB_NAME,
		waitForConnections: true,
		connectionLimit: 10,
		namedPlaceholders: false,
	});
}

async function getPool(): Promise<Pool> {
	if (!poolPromise) {
		poolPromise = createPool();
	}
	return poolPromise;
}

export async function initializeDatabase(): Promise<void> {
	const pool = await getPool();

	await pool.execute(`
		CREATE TABLE IF NOT EXISTS users (
			id INT AUTO_INCREMENT PRIMARY KEY,
			email VARCHAR(255) NOT NULL UNIQUE,
			password_hash BLOB,
			salt BLOB,
			role ENUM('admin','quiz_manager','user') NOT NULL DEFAULT 'user',
			reset_token VARCHAR(128),
			reset_expires DATETIME NULL,
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
		) ENGINE=InnoDB;
	`);

	await pool.execute(`
		CREATE TABLE IF NOT EXISTS topics (
			id INT AUTO_INCREMENT PRIMARY KEY,
			title VARCHAR(255) NOT NULL,
			description TEXT,
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
		) ENGINE=InnoDB;
	`);

	await pool.execute(`
		CREATE TABLE IF NOT EXISTS questions (
			id INT AUTO_INCREMENT PRIMARY KEY,
			title VARCHAR(255) NOT NULL,
			body MEDIUMTEXT,
			topic_id INT NULL,
			created_by INT NULL,
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
			CONSTRAINT fk_questions_topic FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE SET NULL,
			CONSTRAINT fk_questions_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
		) ENGINE=InnoDB;
	`);

	await pool.execute(`
		CREATE TABLE IF NOT EXISTS answers (
			id INT AUTO_INCREMENT PRIMARY KEY,
			question_id INT NOT NULL,
			body TEXT NOT NULL,
			is_correct TINYINT(1) DEFAULT 0,
			created_by INT NULL,
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
			CONSTRAINT fk_answers_question FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE,
			CONSTRAINT fk_answers_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
		) ENGINE=InnoDB;
	`);

	await pool.execute(`
		CREATE TABLE IF NOT EXISTS quiz_results (
			id INT AUTO_INCREMENT PRIMARY KEY,
			user_id INT NOT NULL,
			topic_id INT NOT NULL,
			score INT NOT NULL,
			total_questions INT NOT NULL,
			taken_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
			CONSTRAINT fk_results_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
			CONSTRAINT fk_results_topic FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE CASCADE
		) ENGINE=InnoDB;
	`);
}

type QueryArgs = Parameters<Pool["query"]>;
type ExecuteArgs = Parameters<Pool["execute"]>;

const db = {
	query: async (...args: QueryArgs) => {
		const pool = await getPool();
		return pool.query(...args);
	},
	execute: async (...args: ExecuteArgs) => {
		const pool = await getPool();
		return pool.execute(...args);
	},
} as Pick<Pool, "query" | "execute">;

export default db;


