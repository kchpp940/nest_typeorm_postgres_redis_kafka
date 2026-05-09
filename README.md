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

### `POST /products`
Cria um novo produto (Salva no DB, Cache e emite evento Kafka).

**Request Body:**
```json
{
  "name": "Product Name",
  "description": "Product Description",
  "price": 99.99,
  "stock": 100
}
```

---

### `GET /products`
Lista produtos com suporte a busca combinada, paginação por cursor e ordenação.
Busca do Cache primeiro, depois do DB. Resultados são cacheados por 1 hora.

**Query Parameters (todos opcionais):**

| Parâmetro | Tipo | Descrição |
|-----------|------|-----------|
| `keyword` | string | Busca por nome ou descrição (case-insensitive, partial match) |
| `minPrice` | number | Preço mínimo |
| `maxPrice` | number | Preço máximo |
| `minStock` | number | Estoque mínimo |
| `maxStock` | number | Estoque máximo |
| `sortOrder` | string | Ordem de criação: `ASC` ou `DESC` (padrão: `DESC`) |
| `cursor` | string | Cursor para paginação (obtido da resposta anterior) |
| `limit` | number | Itens por página (padrão: 20, máximo: 100) |

**Response Body (`PaginatedResult<Product>`):**
```json
{
  "items": [
    {
      "id": "uuid",
      "name": "Product Name",
      "description": "Product Description",
      "price": 99.99,
      "stock": 100,
      "createdAt": "2024-01-01T00:00:00.000Z",
      "updatedAt": "2024-01-01T00:00:00.000Z"
    }
  ],
  "nextCursor": "base64-encoded-cursor",
  "hasMore": true
}
```

**Campos da resposta:**
- `items`: Array de produtos
- `nextCursor`: Cursor para a próxima página (null se não houver mais itens)
- `hasMore`: Indica se há mais itens para buscar

**Exemplos:**
```bash
# Busca básica
GET /products

# Busca por palavra-chave
GET /products?keyword=laptop

# Filtro de preço
GET /products?minPrice=100&maxPrice=1000

# Filtro de estoque
GET /products?minStock=10

# Ordenação ASC
GET /products?sortOrder=ASC

# Paginação (primeira página)
GET /products?limit=20

# Paginação (próxima página, usando cursor da resposta anterior)
GET /products?cursor=eyJjcmVhdGVkQXQiOiI...&limit=20

# Combinação de todos os parâmetros
GET /products?keyword=phone&minPrice=200&maxPrice=800&minStock=5&sortOrder=DESC&limit=10
```

**Cache:**
- Chaves de cache são geradas incluindo todos os parâmetros de busca
- Diferentes condições de filtro geram chaves diferentes (não há poluição de cache)
- Cache invalidado automaticamente ao criar/atualizar/remover produtos

---

### `GET /products/:id`
Detalhes de um produto.

**Response:**
```json
{
  "id": "uuid",
  "name": "Product Name",
  "description": "Product Description",
  "price": 99.99,
  "stock": 100,
  "createdAt": "2024-01-01T00:00:00.000Z",
  "updatedAt": "2024-01-01T00:00:00.000Z"
}
```

---

### `PATCH /products/:id`
Atualiza um produto (atualiza DB, Cache e emite evento Kafka).

**Request Body:**
```json
{
  "name": "Updated Name",
  "price": 89.99
}
```

---

### `DELETE /products/:id`
Remove um produto (remove do DB, invalida Cache e emite evento Kafka).

## 🐳 Docker (Opcional - Aplicação completa)

Se desejar rodar a aplicação inteira (incluindo o app NestJS) via Docker:
*Nota: É necessário ajustar o `docker-compose.yml` para incluir o serviço `app` e o `postgres` se não estiver usando local.*

```bash
docker-compose up --build -d
```
