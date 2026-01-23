const { Client } = require('pg');
require('dotenv').config();

async function createDatabase() {
    const client = new Client({
        host: process.env.DB_HOST || 'localhost',
        port: process.env.DB_PORT || 5432,
        user: process.env.DB_USERNAME || 'postgres',
        password: process.env.DB_PASSWORD || 'postgres',
        database: 'postgres', // Conecta no banco default para poder criar o outro
    });

    try {
        await client.connect();

        const res = await client.query(`SELECT 1 FROM pg_database WHERE datname = '${process.env.DB_DATABASE}'`);

        if (res.rowCount === 0) {
            console.log(`Criando banco de dados ${process.env.DB_DATABASE}...`);
            await client.query(`CREATE DATABASE "${process.env.DB_DATABASE}"`);
            console.log('Banco de dados criado com sucesso!');
        } else {
            console.log(`Banco de dados ${process.env.DB_DATABASE} já existe.`);
        }
    } catch (err) {
        console.error('Erro ao criar banco de dados:', err);
    } finally {
        await client.end();
    }
}

createDatabase();
