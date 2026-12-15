#!/usr/bin/env node

// Create the application database from database_init.sql (schema + reference
// lists, no accounts and no sampling data).
//
// Usage: npm run init-db      (connection settings from .env)
//
// It only works on an EMPTY database. If the target already has tables it stops
// without changing anything, so running it against a live database by mistake is
// harmless.
const mysql = require('mysql2/promise');
const fs = require('fs').promises;
const path = require('path');
require('dotenv').config();

async function initializeDatabase() {
    const host = process.env.DB_HOST || 'localhost';
    const port = Number.parseInt(process.env.DB_PORT, 10) || 3306;
    const databaseName = process.env.DB_NAME || 'sweetl23_partner_demo';
    let connection;

    try {
        console.log(`Creating database ${databaseName} on ${host}:${port} ...`);

        // Connect without a database first: it may not exist yet.
        connection = await mysql.createConnection({
            host,
            port,
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASS || 'mysql',
            charset: 'utf8mb4',
            multipleStatements: true
        });

        const [existingTables] = await connection.query(
            'SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?',
            [databaseName]
        );
        if (existingTables.length > 0) {
            throw new Error(
                `${databaseName} on ${host}:${port} already has ${existingTables.length} tables. ` +
                'Nothing was changed. Use an empty database, or drop this one first if it is a local copy you no longer need.'
            );
        }

        await connection.query(
            `CREATE DATABASE IF NOT EXISTS ${mysql.escapeId(databaseName)}
             CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
        );
        await connection.changeUser({ database: databaseName });

        const schemaPath = path.join(__dirname, '..', 'database_init.sql');
        await connection.query(await fs.readFile(schemaPath, 'utf8'));

        const [[{ tableCount }]] = await connection.query(
            'SELECT COUNT(*) AS tableCount FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()'
        );
        const [[{ polymerCount }]] = await connection.query(
            'SELECT COUNT(*) AS polymerCount FROM PolymerType_Ref'
        );
        const [[{ sourceTypeCount }]] = await connection.query(
            'SELECT COUNT(*) AS sourceTypeCount FROM DataSourceTypeReference'
        );

        console.log(`Done: ${tableCount} tables, ${polymerCount} polymers, ${sourceTypeCount} data-source types.`);
        console.log('There are no user accounts yet. Start the app (npm run dev) and create one on /signup.');
    } catch (error) {
        console.error('Database initialization failed:', error.message);

        if (error.code === 'ER_ACCESS_DENIED_ERROR') {
            console.error('Check DB_USER and DB_PASS in .env (an empty DB_PASS is not supported).');
        } else if (error.code === 'ECONNREFUSED') {
            console.error('Check that the database server is running and that DB_HOST and DB_PORT in .env are right.');
        }

        process.exitCode = 1;
    } finally {
        if (connection) {
            await connection.end();
        }
    }
}

initializeDatabase();
