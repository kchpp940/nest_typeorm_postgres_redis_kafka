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
- **Throttler** (Rate Limiting por IP)

## 🛡️ Segurança e Resiliência

### Rate Limiting (Limitação de Requisições)
Para proteger a API contra abusos e ataques de negação de serviço (DoS), foi implementado o **Rate Limiting** utilizando a biblioteca `@nestjs/throttler`. O controle é feito **por IP** do cliente.

- **Limite Global:** Máximo de **10 requisições** a cada 1 minuto (60s).
- **Limite Específico (Criação de Produtos):** Máximo de **3 criações** (`POST /products`) a cada 1 minuto. Isso protege o banco de dados e o broker de mensagens contra SPAM.

Caso o limite seja excedido, a API retorna:
```json
{
  "statusCode": 429,
  "message": "ThrottlerException: Too Many Requests"
}
```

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

### ⚠️ Sincronização de Schema (Soft Delete)

Este projeto usa `@DeleteDateColumn()` do TypeORM para implementar **soft delete**. O campo `deletedAt` é gerenciado automaticamente:

- **Ambiente de Desenvolvimento:** O projeto usa `synchronize: true` (definido no `AppModule`). O TypeORM criará automaticamente a coluna `deletedAt` na tabela `product` ao iniciar a aplicação.
- **Ambiente de Produção:** `synchronize: true` **NÃO DEVE** ser usado em produção. Para implantar em produção, você **DEVE** criar e executar uma migration TypeORM para adicionar a coluna `deletedAt` ao banco de dados existente.

**Exemplo de migration (referência):**
```typescript
import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddDeletedAtToProduct1234567890123 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'product',
      new TableColumn({
        name: 'deletedAt',
        type: 'timestamp',
        isNullable: true,
        default: null,
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('product', 'deletedAt');
  }
}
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

A API possui endpoints de health check abrangentes para monitoramento da aplicação e suas dependências:

| Endpoint | Descrição | Uso Ideal |
|----------|-----------|-----------|
| `GET /health` | Health check completo de todas as dependências | Monitoramento geral |
| `GET /health/live` | Verifica se a aplicação está rodando | Kubernetes Liveness Probe |
| `GET /health/ready` | Verifica se a aplicação está pronta para receber requisições | Kubernetes Readiness Probe |
| `GET /health/detailed` | Relatório detalhado de todos os serviços (não falha em caso de erro) | Diagnóstico de problemas |

**Exemplo de resposta saudável (`/health` ou `/health/ready`):**
```json
{
  "status": "ok",
  "info": {
    "database": {
      "status": "up"
    },
    "redis": {
      "status": "up",
      "latency": "2ms",
      "timestamp": "2026-05-11T10:00:00.000Z"
    },
    "kafka": {
      "status": "up",
      "brokers": ["localhost:9092"],
      "timestamp": "2026-05-11T10:00:00.000Z"
    }
  },
  "error": {},
  "details": {
    "database": {
      "status": "up"
    },
    "redis": {
      "status": "up",
      "latency": "2ms",
      "timestamp": "2026-05-11T10:00:00.000Z"
    },
    "kafka": {
      "status": "up",
      "brokers": ["localhost:9092"],
      "timestamp": "2026-05-11T10:00:00.000Z"
    }
  }
}
```

**Exemplo de resposta com falha (`/health/detailed`):**
```json
{
  "status": "down",
  "service": "products-api",
  "timestamp": "2026-05-11T10:00:00.000Z",
  "uptime": 45.5,
  "details": {
    "database": {
      "status": "up"
    },
    "redis": {
      "status": "down",
      "message": "Connection refused",
      "timestamp": "2026-05-11T10:00:00.000Z"
    },
    "kafka": {
      "status": "up",
      "brokers": ["localhost:9092"],
      "timestamp": "2026-05-11T10:00:00.000Z"
    }
  }
}
```

### Verificação de Saúde na Inicialização

Ao iniciar a aplicação, o sistema automaticamente verifica a conectividade com todas as dependências críticas:

```
============================================
🚀 Starting Products API...
============================================
📋 Environment: development
📍 Port: 3000
🗄️  Database: localhost:5432
📦 Redis: localhost:6379
📨 Kafka: localhost:9092
✅ PostgreSQL connection verified successfully
✅ Redis connection verified successfully
✅ Kafka connection verified successfully
=== All critical dependencies are healthy ===
✅ All critical dependencies verified - Application ready
============================================
✅ Products API started successfully!
============================================
```

**Se houver falhas na inicialização:**
```
❌ Redis connection failed: Connection refused
=== STARTUP WARNING: Critical dependencies unhealthy: Redis ===
⚠️  Products API started with warnings!
⚠️  Some critical dependencies may be unhealthy
```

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
