<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

# Products API (NestJS + TypeORM + Redis + Kafka)

API RESTful para gerenciamento de produtos desenvolvida com **NestJS**. O projeto utiliza **PostgreSQL** para persistência principal, **Redis** para cache e **Kafka** para emissão de eventos de domínio.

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

## 🏗️ Arquitetura e Fronteiras de Engenharia

### Camadas e Responsabilidades

| Camada | Componente | Responsabilidade |
|--------|-----------|-----------------|
| Controller | `ProductsController` | Recebe requisições HTTP, valida entrada (via DTO), delega para o Service |
| Service | `ProductsService` | Orquestra a lógica de negócio, coordena DB, Redis e Kafka |
| Persistência | TypeORM Repository | Operações de banco de dados (PostgreSQL) |
| Cache | Redis (via `ProductCacheService`) | Cache de leitura e invalidação |
| Eventos | Kafka | Emissão de eventos de domínio |

### Detalhes Técnicos

**Produto (`Product` Entity):**
- Campos: `id` (UUID), `name`, `description`, `price` (decimal), `stock` (int), `createdAt`, `updatedAt`
- **Não implementa soft delete** - a exclusão é física (`repository.remove`)

**Cache Strategy:**
- Chaves fixas:
  - `products:all` - Cache da lista completa de produtos
  - `products:${id}` - Cache de produto individual
- TTL: 1 hora (3600 segundos)
- Invalidação:
  - Create: Remove `products:all`, adiciona `products:${id}`
  - Update: Remove `products:all`, atualiza `products:${id}`
  - Delete: Remove `products:all` e `products:${id}`

**Eventos Kafka:**
- `product_created` - Quando um produto é criado
- `product_updated` - Quando um produto é atualizado
- `product_deleted` - Quando um produto é removido

## 🐳 Docker (Opcional - Aplicação completa)

Se desejar rodar a aplicação inteira (incluindo o app NestJS) via Docker:
*Nota: É necessário ajustar o `docker-compose.yml` para incluir o serviço `app` e o `postgres` se não estiver usando local.*

```bash
docker-compose up --build -d
```
