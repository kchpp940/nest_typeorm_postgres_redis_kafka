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
- `POST /products/:id/deduct-stock`: **扣减商品库存**（并发安全，带事件通知）。

### 📦 库存扣减接口 (`POST /products/:id/deduct-stock`)

使用数据库原子条件更新保证并发安全，成功后清理缓存并发送 Kafka 事件。

**请求示例：**
```bash
curl -X POST "http://localhost:3000/products/123e4567-e89b-12d3-a456-426614174000/deduct-stock" \
  -H "Content-Type: application/json" \
  -d '{"quantity": 3}'
```

**请求体说明：**
| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `quantity` | number | 是 | 扣减数量，必须是 >= 1 的整数 |

**返回状态说明：**

| 状态 | `status` | `eventSent` | `compensationRequired` | 说明 | 可重试？ |
|------|----------|-------------|------------------------|------|----------|
| 200 OK | `COMPLETED` | `true` | `false` | 库存扣减成功，事件已发送 | ❌ 不可重试 |
| 200 OK | `PARTIAL_SUCCESS` | `false` | `true` | 库存扣减成功，但事件发送失败 | ❌ **不可重试** |
| 400 | - | - | - | 请求参数验证失败 | ✅ 修正参数后重试 |
| 404 | - | - | - | 商品不存在 | - |
| 409 | - | - | - | 库存不足 | - |

**COMPLETED 响应示例：**
```json
{
  "success": true,
  "status": "COMPLETED",
  "productId": "123e4567-e89b-12d3-a456-426614174000",
  "previousStock": 10,
  "newStock": 7,
  "quantityDeducted": 3,
  "eventSent": true,
  "compensationRequired": false
}
```

**PARTIAL_SUCCESS 响应示例：**
```json
{
  "success": true,
  "status": "PARTIAL_SUCCESS",
  "productId": "123e4567-e89b-12d3-a456-426614174000",
  "previousStock": 10,
  "newStock": 7,
  "quantityDeducted": 3,
  "eventSent": false,
  "compensationRequired": true,
  "message": "Stock deducted successfully but event notification failed. Do NOT retry this operation as stock has already been deducted. Compensation action may be required for downstream systems."
}
```

**⚠️ 重要提示：**
1. **两种状态都表示库存已扣减**，绝对不可重试！
2. `PARTIAL_SUCCESS` 时需要**补偿操作**下游系统（如重新发送事件、手动同步等）
3. `message` 字段会包含详细的操作说明，可直接展示给用户或记录日志
4. 服务端会记录完整的补偿日志，包含 `productId`、`quantity`、`previousStock`、`newStock`

## 🐳 Docker (Opcional - Aplicação completa)

Se desejar rodar a aplicação inteira (incluindo o app NestJS) via Docker:
*Nota: É necessário ajustar o `docker-compose.yml` para incluir o serviço `app` e o `postgres` se não estiver usando local.*

```bash
docker-compose up --build -d
```
