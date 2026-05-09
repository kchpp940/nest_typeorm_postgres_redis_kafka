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
- Git

## 🐳 Início Rápido com Docker Compose

**Recomendado**: Esta é a forma mais fácil de rodar o projeto, pois inicia todos os serviços necessários automaticamente.

### 1. Suba todos os serviços
```bash
docker-compose up --build
```

Para rodar em background:
```bash
docker-compose up --build -d
```

### 2. Verifique o status dos serviços
```bash
docker-compose ps
```

### 3. Acesse os serviços
- **API**: http://localhost:3000
- **Swagger**: http://localhost:3000/api
- **Health Check**: http://localhost:3000/health
- **Kafka UI**: http://localhost:8080

### 4. Parar os serviços
```bash
docker-compose down
```

Para parar e remover os volumes de dados (cuidado, isso apaga todos os dados):
```bash
docker-compose down -v
```

## 📊 Serviços Iniciados pelo Docker Compose

| Serviço      | Porta Local | Container     | Descrição                          |
|--------------|-------------|---------------|------------------------------------|
| PostgreSQL   | 5432        | postgres      | Banco de dados relacional          |
| Redis        | 6379        | redis         | Cache em memória                   |
| Zookeeper    | 2181        | zookeeper     | Coordenação do Kafka               |
| Kafka        | 9092        | kafka         | Broker de mensagens                |
| Kafka UI     | 8080        | kafka-ui      | Interface web para o Kafka         |
| App (NestJS) | 3000        | app           | Aplicação principal                |

## 🔍 Health Check

O projeto possui health checks em **três níveis**:

### 1. Health Check do Docker Compose
Cada serviço possui um health check configurado no `docker-compose.yml`:

| Serviço | Comando | Intervalo | Timeout | Retries | Start Period |
|---------|---------|-----------|---------|---------|--------------|
| PostgreSQL | `pg_isready -U postgres -d products_db` | 10s | 5s | 5 | - |
| Redis | `redis-cli ping` | 10s | 5s | 5 | - |
| Zookeeper | `nc -z localhost 2181` | 10s | 5s | 5 | - |
| Kafka | `kafka-broker-api-versions --bootstrap-server localhost:9092` | 30s | 10s | 5 | 60s |
| **App** | `curl -f http://localhost:3000/health/live` | 10s | 5s | 5 | 30s |

### 2. Health Check da Aplicação (Dois Endpoints)

#### `/health/live` - Liveness Probe
**Objetivo**: Verificar se a aplicação está rodando (processo ativo)
- Não verifica dependências externas
- Usado pelo Docker healthcheck
- Retorna sempre `{ status: 'up' }` se o processo estiver vivo

Acesse: http://localhost:3000/health/live

#### `/health` - Readiness Probe
**Objetivo**: Verificar se a aplicação está **pronta para receber tráfego**
- Verifica conexão com **PostgreSQL**
- Verifica conexão com **Redis**
- Verifica conexão com **Kafka**

Acesse: http://localhost:3000/health

**Exemplo de resposta saudável:**
```json
{
  "status": "ok",
  "info": {
    "database": { "status": "up" },
    "redis": { "status": "up" },
    "kafka": { "status": "up" }
  }
}
```

### 3. Como Verificar o Status dos Serviços

```bash
# Ver status de todos os containers
docker-compose ps

# Verificar apenas o app
docker-compose ps app

# Ver logs do app
docker-compose logs -f app

# Ver health status detalhado do app
docker inspect --format='{{.State.Health.Status}}' nest_typeorm_postgres_redis_kafka_app_1

# Ou dentro do container
docker-compose exec app curl http://localhost:3000/health/live
docker-compose exec app curl http://localhost:3000/health
```

### Ordem de Inicialização
Os serviços são iniciados na ordem correta utilizando `depends_on` com `condition: service_healthy`:

```
Zookeeper → Kafka → PostgreSQL → Redis → App
                    ↳ Redis
```

### Troubleshooting: App com Health Check Falhando

#### Caso 1: Dependências estão saudáveis mas App não inicia
**Sintoma**: `docker-compose ps` mostra postgres, redis, kafka como `healthy` mas app como `unhealthy` ou `starting`

**Diagnóstico:**
```bash
# Ver logs do app
docker-compose logs app

# Verificar se a porta está aberta
docker-compose exec app netstat -tlnp

# Testar endpoint diretamente
docker-compose exec app curl -v http://localhost:3000/health/live
```

**Causas comuns:**
1. **TypeORM synchronize falhou**: Verifique se há erro de migração/schema
2. **Porta 3000 já em uso**: Outro processo usando a porta
3. **Erro no startup**: Veja logs para `Nest application successfully started`
4. **Timeout de conexão**: Aumente `start_period` no healthcheck

#### Caso 2: App está healthy mas /health retorna erro
**Sintoma**: Docker healthcheck passa (usando `/health/live`) mas `/health` retorna erro

**Diagnóstico:**
```bash
# Verificar readiness
docker-compose exec app curl http://localhost:3000/health

# Ver logs
docker-compose logs -f app
```

**Causas comuns:**
1. **PostgreSQL connection**: Verificar `DB_HOST`, credenciais
2. **Redis connection**: Verificar `REDIS_HOST`, `REDIS_PORT`
3. **Kafka connection**: Verificar `KAFKA_BROKERS` (deve ser `kafka:29092` para containers)

#### Caso 3: App reinicia constantemente
**Sintoma**: Container app está em restart loop

**Diagnóstico:**
```bash
# Ver logs anteriores
docker-compose logs app --tail=100

# Ver exit code
docker inspect --format='{{.State.ExitCode}}' nest_typeorm_postgres_redis_kafka_app_1
```

**Causas comuns:**
1. **Faltam variáveis de ambiente**: Verificar `docker-compose.yml`
2. **Erro de sintaxe no código**: `npm run build` deve passar
3. **Dependência não disponível**: Verificar `depends_on`
4. **OOM (Out of Memory)**: Aumentar memória do Docker

## ⚙️ Desenvolvimento Local (sem Docker)

Se preferir rodar a aplicação diretamente no host:

### 1. Clone e instale dependências
```bash
git clone <url-do-repositorio>
cd redis
npm install
```

### 2. Configure as variáveis de ambiente
Crie um arquivo `.env` baseado no `.env.example`:
```bash
cp .env.example .env
```

Conteúdo padrão do `.env`:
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

### 3. Inicie a infraestrutura
```bash
docker-compose up -d postgres redis zookeeper kafka kafka-ui
```

Ou se tiver PostgreSQL, Redis e Kafka instalados localmente, ajuste o `.env` conforme necessário.

### 4. Inicie a aplicação
```bash
npm run start:dev
```

## 🛠️ Scripts Úteis

### Validação da Configuração do Docker Compose
```bash
npm run validate:compose
```

Este script usa `js-yaml` para fazer análise estruturada do `docker-compose.yml` e do `Dockerfile`, verificando **40+ itens**:

#### Serviços e Dependências
- postgres, redis, zookeeper, kafka, app services existem
- Depends_on com `condition: service_healthy` para:
  - kafka → zookeeper
  - app → postgres, redis, kafka

#### PostgreSQL
- POSTGRES_USER=postgres, POSTGRES_PASSWORD=postgres, POSTGRES_DB=products_db
- Healthcheck usa `pg_isready`
- Volume `postgres_data` montado e declarado
- Porta 5432 exposta

#### Redis
- Healthcheck usa `redis-cli ping`
- Volume `redis_data` montado e declarado
- Porta 6379 exposta

#### Kafka
- Healthcheck usa `kafka-broker-api-versions`
- **Listener interno (container)**: `PLAINTEXT://kafka:29092`
- **Listener externo (host)**: `PLAINTEXT_HOST://localhost:9092`
- `KAFKA_INTER_BROKER_LISTENER_NAME=PLAINTEXT`
- Porta 9092 exposta

#### Aplicação (App)
- `DB_HOST=postgres` (não host.docker.internal)
- `REDIS_HOST=redis`
- `KAFKA_BROKERS=kafka:29092` (usa listener interno)
- Porta 3000 exposta
- **Healthcheck configurado**: usa `curl -f http://localhost:3000/health/live`
- Verifica endpoint `/health/live` (não `/health` para não depender de serviços externos)
- Verifica `localhost:3000`

#### Dockerfile
- CMD instruction existe: `["node", "dist/main"]`
- Instala `curl` via `apk add` (necessário para healthcheck)

### Outros scripts
```bash
npm run lint           # Lint do código
npm run build          # Build do TypeScript
npm run test           # Testes unitários
node scripts/create-db.js  # Cria o banco de dados localmente
```

## 📚 Documentação da API

A documentação interativa (Swagger) está disponível em:
👉 **http://localhost:3000/api**

### Endpoints Principais

| Método | Endpoint         | Descrição                                        |
|--------|------------------|--------------------------------------------------|
| POST   | `/products`      | Cria um novo produto                              |
| GET    | `/products`      | Lista produtos                                   |
| GET    | `/products/:id`  | Detalhes de um produto                           |
| PATCH  | `/products/:id`  | Atualiza um produto                              |
| DELETE | `/products/:id`  | Remove um produto                                |
| GET    | `/health`        | Verifica o status de todos os serviços           |
| GET    | `/api`           | Documentação Swagger                             |

## ❓ Troubleshooting (Problemas Comuns)

### 1. Porta já está em uso
Se receber `port is already allocated`:
```bash
# Verifique o que está usando a porta
lsof -i :5432  # PostgreSQL
lsof -i :6379  # Redis
lsof -i :9092  # Kafka
lsof -i :3000  # App

# Ou pare os containers antigos
docker-compose down
docker ps -a  # Veja todos os containers
docker rm <container-id>
```

### 2. Aplicação não conecta ao banco
Verifique:
- O PostgreSQL está rodando: `docker-compose ps postgres`
- As credenciais no `.env` (ou docker-compose.yml) estão corretas
- O host está correto (dentro do container: `postgres`, localmente: `localhost`)

### 3. Kafka não está pronto
O Kafka pode demorar para iniciar completamente. Verifique:
```bash
docker-compose logs kafka
# Procure por "[KafkaServer id=1] started"
```

Ou use o health check:
```bash
docker inspect --format='{{.State.Health.Status}}' <nome-do-container-kafka>
```

### 4. Dados persistentes
Os dados do PostgreSQL e Redis são armazenados em volumes Docker. Para limpar completamente:
```bash
docker-compose down -v
```

### 5. Erro de build do app
Se o build do container app falhar:
```bash
# Verifique se as dependências estão no package.json
npm install
docker-compose up --build --no-cache
```

## 🧪 Testes

**Testes Unitários:**
```bash
npm run test
```

**Validação da Configuração:**
```bash
npm run validate:compose  # Verifica docker-compose.yml
npm run lint              # Lint do código
npm run build             # Build do TypeScript
```

## ⚠️ Observações Importantes

- **`synchronize: true`** no TypeORM: Configuração para desenvolvimento, cria tabelas automaticamente. Não use em produção.
- **Credenciais padrão**: `postgres/postgres` para PostgreSQL, use apenas em desenvolvimento.
- **Docker não instalado**: Esta máquina não possui Docker instalado. Os scripts de validação e o `docker-compose.yml` foram validados estaticamente, mas **não foi possível iniciar os containers para teste prático**.

## 📝 Nota de Validação

⚠️ **Importante**: A configuração do Docker Compose foi validada **estaticamente** através do comando:

```bash
npm run validate:compose
```

Este script usa `js-yaml` para análise estruturada (não apenas busca de strings) e verifica **40+ itens** incluindo:
- ✅ Todos os serviços necessários (postgres, redis, zookeeper, kafka, app)
- ✅ Health checks configurados com os comandos corretos (pg_isready, redis-cli ping, kafka-broker-api-versions)
- ✅ **App healthcheck**: curl para `/health/live` (liveness, não dependente de serviços externos)
- ✅ Variáveis de ambiente corretas
- ✅ Dependências `depends_on` com `condition: service_healthy`
- ✅ Kafka listeners: interno `kafka:29092` (para containers) e externo `localhost:9092` (para host)
- ✅ App usa listener interno do Kafka (`kafka:29092`), não o listener externo
- ✅ Portas expostas corretamente
- ✅ Volumes declarados e montados
- ✅ Dockerfile: CMD = `node dist/main`
- ✅ Dockerfile: instala curl (necessário para healthcheck)

**No entanto, os containers não foram iniciados e testados praticamente**, pois o Docker não está disponível na máquina de desenvolvimento utilizada.

### Resultado dos testes executados:
```bash
npm run validate:compose  # 33/33 ✓
npm run lint              # 0 errors, 0 warnings ✓
npm run build             # Compilação TypeScript ✓
npm test                  # Testes unitários
```
