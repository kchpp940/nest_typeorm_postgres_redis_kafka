<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

# Products API (NestJS + TypeORM + Redis + Kafka)

API RESTful para gerenciamento de produtos desenvolvida com **NestJS**. O projeto utiliza **PostgreSQL** para persistência principal, **Redis** para cache (estratégia Write-Through) e **Kafka** para emissão de eventos de domínio.

## 🚀 Tecnologias

- **Node.js** & **NestJS**
- **TypeORM** & **PostgreSQL** (Banco de dados relacional)
- **Redis** (Cache)
- **Apache Kafka** (Mensageria/Eventos)
- **Docker** & **Docker Compose**
- **Swagger** (Documentação da API)

## 📋 Pré-requisitos

- Node.js (v18+)
- Docker e Docker Compose
- PostgreSQL (Instalado localmente ou via Docker)
- Git

## 🛠️ Instalação e Configuração

1. **Clone o repositório:**
   ```bash
   git clone <url-do-repositorio>
   cd redis
   ```

2. **Instale as dependências:**
   ```bash
   npm install
   ```

3. **Configure as variáveis de ambiente:**
   Verifique o arquivo `.env` na raiz do projeto. Exemplo de configuração padrão:
   ```env
   REDIS_HOST=localhost
   REDIS_PORT=6379

   DB_HOST=localhost
   DB_PORT=5432
   DB_USERNAME=postgres
   DB_PASSWORD=postgres
   DB_DATABASE=products_db

   KAFKA_BROKERS=localhost:9092
   ```

4. **Inicie a infraestrutura (Redis e Kafka) via Docker:**
   ```bash
   docker-compose up -d
   ```
   *Isso iniciará o Redis, Zookeeper e Kafka.*

5. **Configure o Banco de Dados (PostgreSQL):**
   *Certifique-se de que o PostgreSQL está rodando localmente (porta 5432).*
   Rode o script para criar o banco de dados `products_db` (se ainda não existir):
   ```bash
   node scripts/create-db.js
   ```

## ▶️ Execução

**Modo de Desenvolvimento:**
```bash
npm run start:dev
```

**Modo de Produção:**
```bash
npm run build
npm run start:prod
```

## 📚 Documentação da API

A documentação interativa (Swagger) está disponível em:
👉 **http://localhost:3000/api**

### Health Check (Monitoramento)
Verifique o status de todos os serviços (Banco, Redis, Kafka) em:
👉 **http://localhost:3000/health**

## 🧪 Testes

**Testes Unitários:**
```bash
npm run test
```

## 📡 Endpoints Principais

- `POST /products`: Cria um novo produto (Salva no DB, Cache e emite evento Kafka).
- `GET /products`: Lista produtos (Busca do Cache ou DB).
- `GET /products/:id`: Detalhes de um produto.
- `PATCH /products/:id`: Atualiza um produto.
- `DELETE /products/:id`: Remove um produto.

## 🐳 Docker (Opcional - Aplicação completa)

Se desejar rodar a aplicação inteira (incluindo o app NestJS) via Docker:
*Nota: É necessário ajustar o `docker-compose.yml` para incluir o serviço `app` e o `postgres` se não estiver usando local.*

```bash
docker-compose up --build -d
```
