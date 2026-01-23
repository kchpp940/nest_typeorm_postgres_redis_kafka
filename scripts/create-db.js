const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

// Função simples para ler .env sem dependência
function getEnvConfig() {
    try {
        const envPath = path.resolve(__dirname, '..', '.env');
        const envFile = fs.readFileSync(envPath, 'utf8');
        const config = {};
        envFile.split('\n').forEach(line => {
            const parts = line.split('=');
            if (parts.length >= 2) {
                const key = parts[0].trim();
                const value = parts[1].trim();
                config[key] = value;
            }
        });
        return config;
    } catch (e) {
        console.log('Arquivo .env não encontrado ou erro ao ler, usando padrões.');
        return {};
    }
}

async function createDatabase() {
    const env = getEnvConfig();

    const client = new Client({
        host: env.DB_HOST || 'localhost',
        port: parseInt(env.DB_PORT) || 5432,
        user: env.DB_USERNAME || 'postgres',
        password: env.DB_PASSWORD || 'postgres',
        database: 'postgres', // Conecta no banco padrão do sistema
    });

    console.log(`Tentando conectar ao Postgres em ${client.host}:${client.port} como ${client.user}...`);

    try {
        await client.connect();

        const targetDb = env.DB_DATABASE || 'products_db';
        const res = await client.query(`SELECT 1 FROM pg_database WHERE datname = '${targetDb}'`);

        if (res.rowCount === 0) {
            console.log(`Criando banco de dados "${targetDb}"...`);
            await client.query(`CREATE DATABASE "${targetDb}"`);
            console.log('✅ Banco de dados criado com sucesso!');
        } else {
            console.log(`ℹ️ Banco de dados "${targetDb}" já existe.`);
        }
    } catch (err) {
        console.error('❌ Erro ao criar banco de dados:', err.message);
        if (err.code === '28P01') {
            console.error('Verifique se a senha no arquivo .env está correta.');
        }
    } finally {
        await client.end();
    }
}

createDatabase();
