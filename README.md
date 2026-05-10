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

### ⚠️ Sincronização de Schema (Soft Delete + Unique Index)

Este projeto usa:
1. `@DeleteDateColumn()` do TypeORM para implementar **soft delete**
2. `@Index()` com condição `WHERE "deletedAt" IS NULL` para **uniqueness de nome de produto ativos**

#### Coluna `deletedAt` (Soft Delete)
O campo `deletedAt` é gerenciado automaticamente:

- **Ambiente de Desenvolvimento:** O projeto usa `synchronize: true` (definido no `AppModule`). O TypeORM criará automaticamente a coluna `deletedAt` na tabela `product` ao iniciar a aplicação.
- **Ambiente de Produção:** `synchronize: true` **NÃO DEVE** ser usado em produção. Para implantar em produção, você **DEVE** criar e executar uma migration TypeORM.

**Exemplo de migration para `deletedAt` (referência):**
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

#### Índice Único `idx_product_name_active` (Uniqueness de Nome)

O índice único condicional garante que **apenas produtos não deletados tenham nomes únicos**. Produtos deletados (`deletedAt IS NOT NULL`) liberam o nome para reuso.

- **Nome do índice:** `idx_product_name_active`
- **Colunas:** `name`, `deletedAt`
- **Condição:** `WHERE "deletedAt" IS NULL`
- **Tipo:** `UNIQUE`

**Exemplo de migration para o índice único (REQUERIDO em produção):**
```typescript
import { MigrationInterface, QueryRunner, TableIndex } from 'typeorm';

export class AddUniqueIndexActiveProductName1234567890124 implements MigrationInterface {
  private readonly INDEX_NAME = 'idx_product_name_active';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createIndex(
      'product',
      new TableIndex({
        name: this.INDEX_NAME,
        columnNames: ['name', 'deletedAt'],
        isUnique: true,
        where: '"deletedAt" IS NULL',
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropIndex('product', this.INDEX_NAME);
  }
}
```

**SQL equivalente (para execução manual):**
```sql
CREATE UNIQUE INDEX idx_product_name_active 
ON product (name, "deletedAt") 
WHERE "deletedAt" IS NULL;
```

#### Resumo de Migrations Obrigatórias para Produção

| Ordem | Migration | Descrição |
|-------|-----------|-----------|
| 1 | `AddDeletedAtToProduct` | Adiciona coluna `deletedAt` para soft delete |
| 2 | `AddUniqueIndexActiveProductName` | Cria índice único condicional `idx_product_name_active` |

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
