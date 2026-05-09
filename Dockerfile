# Configuração de Build
FROM node:18-alpine As development

WORKDIR /usr/src/app

COPY package*.json ./

# Instala apenas dependências de desenvolvimento
RUN npm install

COPY . .

RUN npm run build

# Configuração de Produção
FROM node:18-alpine as production

ARG NODE_ENV=production
ENV NODE_ENV=${NODE_ENV}

RUN apk add --no-cache curl

WORKDIR /usr/src/app

COPY package*.json ./

# Instala apenas dependências de produção
RUN npm install --only=production

COPY . .

COPY --from=development /usr/src/app/dist ./dist

CMD ["node", "dist/main"]
