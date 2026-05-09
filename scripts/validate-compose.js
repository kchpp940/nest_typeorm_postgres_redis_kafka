const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const composePath = path.resolve(__dirname, '..', 'docker-compose.yml');
const dockerfilePath = path.resolve(__dirname, '..', 'Dockerfile');

function getDockerfileCmd() {
  const content = fs.readFileSync(dockerfilePath, 'utf8');
  const cmdMatch = content.match(/^CMD\s+(.+)$/m);
  if (!cmdMatch) return null;
  return cmdMatch[1].trim();
}

function dockerfileHasCurl() {
  const content = fs.readFileSync(dockerfilePath, 'utf8');
  return content.includes('apk add') && content.includes('curl');
}

function loadCompose() {
  const content = fs.readFileSync(composePath, 'utf8');
  return yaml.load(content);
}

function getService(compose, name) {
  return compose?.services?.[name] || null;
}

function hasHealthcheck(service) {
  return service && typeof service.healthcheck === 'object' && service.healthcheck !== null;
}

function hasVolume(service, volumeName) {
  if (!service?.volumes) return false;
  return service.volumes.some(v => 
    typeof v === 'string' && v.includes(volumeName)
  );
}

function hasEnv(service, key, expectedValue) {
  if (!service?.environment) return false;
  
  if (Array.isArray(service.environment)) {
    return service.environment.some(e => {
      if (typeof e === 'string') {
        const [k, ...rest] = e.split('=');
        return k === key && (expectedValue === undefined || rest.join('=') === expectedValue);
      }
      return false;
    });
  }
  
  if (typeof service.environment === 'object') {
    if (expectedValue === undefined) {
      return key in service.environment;
    }
    return service.environment[key] === expectedValue;
  }
  
  return false;
}

function dependsOn(service, dependency) {
  if (!service?.depends_on) return false;
  
  if (Array.isArray(service.depends_on)) {
    return service.depends_on.includes(dependency);
  }
  
  if (typeof service.depends_on === 'object') {
    return dependency in service.depends_on;
  }
  
  return false;
}

function dependsOnWithCondition(service, dependency, condition) {
  if (!service?.depends_on || typeof service.depends_on !== 'object') {
    return false;
  }
  
  const depConfig = service.depends_on[dependency];
  if (!depConfig) return false;
  
  return depConfig.condition === condition;
}

function hasPort(service, portMapping) {
  if (!service?.ports) return false;
  return service.ports.some(p => 
    typeof p === 'string' && p.includes(portMapping)
  );
}

function getEnvValue(service, key) {
  if (!service?.environment) return null;
  
  if (Array.isArray(service.environment)) {
    for (const e of service.environment) {
      if (typeof e === 'string') {
        const [k, ...rest] = e.split('=');
        if (k === key) return rest.join('=');
      }
    }
    return null;
  }
  
  if (typeof service.environment === 'object') {
    return service.environment[key] || null;
  }
  
  return null;
}

function parseListeners(listenerString) {
  const result = {
    internal: null,
    external: null,
    internalPort: null,
    externalPort: null
  };
  
  if (!listenerString) return result;
  
  const listeners = listenerString.split(',');
  for (const listener of listeners) {
    const trimmed = listener.trim();
    const match = trimmed.match(/^([A-Z_]+):\/\/(.+):(\d+)$/);
    if (match) {
      const [, name, host, port] = match;
      if (name === 'PLAINTEXT' || name === 'INTERNAL') {
        result.internal = `${host}:${port}`;
        result.internalPort = parseInt(port);
      } else if (name.includes('HOST') || name === 'EXTERNAL') {
        result.external = `${host}:${port}`;
        result.externalPort = parseInt(port);
      }
    }
  }
  
  return result;
}

const passed = [];
const failed = [];

function test(name, pass, message) {
  if (pass) {
    passed.push(name);
  } else {
    failed.push({ name, message });
  }
}

function runValidation() {
  console.log('============================================');
  console.log('   Validating docker-compose.yml');
  console.log('============================================\n');
  
  const compose = loadCompose();
  const postgres = getService(compose, 'postgres');
  const redis = getService(compose, 'redis');
  const zookeeper = getService(compose, 'zookeeper');
  const kafka = getService(compose, 'kafka');
  const kafkaUi = getService(compose, 'kafka-ui');
  const app = getService(compose, 'app');

  test('postgres service exists', !!postgres, 'service "postgres" not found');
  test('redis service exists', !!redis, 'service "redis" not found');
  test('zookeeper service exists', !!zookeeper, 'service "zookeeper" not found');
  test('kafka service exists', !!kafka, 'service "kafka" not found');
  test('app service exists', !!app, 'service "app" not found');

  if (postgres) {
    test('postgres POSTGRES_USER=postgres', hasEnv(postgres, 'POSTGRES_USER', 'postgres'), 
      `POSTGRES_USER should be "postgres", got "${getEnvValue(postgres, 'POSTGRES_USER')}"`);
    test('postgres POSTGRES_PASSWORD=postgres', hasEnv(postgres, 'POSTGRES_PASSWORD', 'postgres'),
      `POSTGRES_PASSWORD should be "postgres", got "${getEnvValue(postgres, 'POSTGRES_PASSWORD')}"`);
    test('postgres POSTGRES_DB=products_db', hasEnv(postgres, 'POSTGRES_DB', 'products_db'),
      `POSTGRES_DB should be "products_db", got "${getEnvValue(postgres, 'POSTGRES_DB')}"`);
    test('postgres has healthcheck', hasHealthcheck(postgres), 'missing healthcheck configuration');
    test('postgres healthcheck uses pg_isready', 
      postgres?.healthcheck?.test && 
      (typeof postgres.healthcheck.test === 'string' 
        ? postgres.healthcheck.test.includes('pg_isready')
        : JSON.stringify(postgres.healthcheck.test).includes('pg_isready')),
      'healthcheck should use pg_isready command');
    test('postgres uses postgres_data volume', hasVolume(postgres, 'postgres_data'),
      'should mount postgres_data volume');
    test('postgres exposes port 5432', hasPort(postgres, '5432:5432'),
      'port 5432 should be exposed');
  }

  if (redis) {
    test('redis has healthcheck', hasHealthcheck(redis), 'missing healthcheck configuration');
    test('redis healthcheck uses redis-cli ping',
      redis?.healthcheck?.test &&
      (typeof redis.healthcheck.test === 'string'
        ? redis.healthcheck.test.includes('redis-cli')
        : JSON.stringify(redis.healthcheck.test).includes('redis-cli')),
      'healthcheck should use redis-cli ping command');
    test('redis uses redis_data volume', hasVolume(redis, 'redis_data'),
      'should mount redis_data volume');
    test('redis exposes port 6379', hasPort(redis, '6379:6379'),
      'port 6379 should be exposed');
  }

  if (kafka) {
    test('kafka has healthcheck', hasHealthcheck(kafka), 'missing healthcheck configuration');
    test('kafka healthcheck uses kafka-broker-api-versions',
      kafka?.healthcheck?.test &&
      (typeof kafka.healthcheck.test === 'string'
        ? kafka.healthcheck.test.includes('kafka-broker-api-versions')
        : JSON.stringify(kafka.healthcheck.test).includes('kafka-broker-api-versions')),
      'healthcheck should use kafka-broker-api-versions command');
    test('kafka depends_on zookeeper with service_healthy',
      dependsOnWithCondition(kafka, 'zookeeper', 'service_healthy'),
      'kafka should depend on zookeeper with condition: service_healthy');
    test('kafka exposes port 9092', hasPort(kafka, '9092:9092'),
      'port 9092 should be exposed');
    
    const advertisedListeners = getEnvValue(kafka, 'KAFKA_ADVERTISED_LISTENERS');
    const listeners = getEnvValue(kafka, 'KAFKA_LISTENERS');
    const internalListener = parseListeners(advertisedListeners);
    
    if (internalListener.internal) {
      test('kafka internal listener is kafka:29092', internalListener.internal === 'kafka:29092',
        `internal advertised listener should be kafka:29092, got ${internalListener.internal}`);
    } else {
      test('kafka has internal PLAINTEXT listener', !!internalListener.internal,
        `could not find PLAINTEXT listener in KAFKA_ADVERTISED_LISTENERS: ${advertisedListeners}`);
    }
    
    if (internalListener.external) {
      test('kafka external listener is localhost:9092', internalListener.external === 'localhost:9092',
        `external advertised listener should be localhost:9092, got ${internalListener.external}`);
    } else {
      test('kafka has external PLAINTEXT_HOST listener', !!internalListener.external,
        `could not find PLAINTEXT_HOST listener in KAFKA_ADVERTISED_LISTENERS: ${advertisedListeners}`);
    }
    
    test('kafka KAFKA_INTER_BROKER_LISTENER_NAME=PLAINTEXT', 
      hasEnv(kafka, 'KAFKA_INTER_BROKER_LISTENER_NAME', 'PLAINTEXT'),
      `KAFKA_INTER_BROKER_LISTENER_NAME should be PLAINTEXT, got ${getEnvValue(kafka, 'KAFKA_INTER_BROKER_LISTENER_NAME')}`);
  }

  if (app) {
    test('app depends_on postgres with service_healthy',
      dependsOnWithCondition(app, 'postgres', 'service_healthy'),
      'app should depend on postgres with condition: service_healthy');
    test('app depends_on redis with service_healthy',
      dependsOnWithCondition(app, 'redis', 'service_healthy'),
      'app should depend on redis with condition: service_healthy');
    test('app depends_on kafka with service_healthy',
      dependsOnWithCondition(app, 'kafka', 'service_healthy'),
      'app should depend on kafka with condition: service_healthy');
    test('app DB_HOST=postgres', hasEnv(app, 'DB_HOST', 'postgres'),
      `app DB_HOST should be postgres, got ${getEnvValue(app, 'DB_HOST')}`);
    test('app REDIS_HOST=redis', hasEnv(app, 'REDIS_HOST', 'redis'),
      `app REDIS_HOST should be redis, got ${getEnvValue(app, 'REDIS_HOST')}`);
    test('app KAFKA_BROKERS=kafka:29092', hasEnv(app, 'KAFKA_BROKERS', 'kafka:29092'),
      `app KAFKA_BROKERS should be kafka:29092 (internal listener), got ${getEnvValue(app, 'KAFKA_BROKERS')}`);
    test('app exposes port 3000', hasPort(app, '3000:3000'),
      'port 3000 should be exposed');
    test('app has healthcheck', hasHealthcheck(app),
      'app should have healthcheck configuration');
    
    if (app?.healthcheck?.test) {
      const hcTest = typeof app.healthcheck.test === 'string'
        ? app.healthcheck.test
        : JSON.stringify(app.healthcheck.test);
      
      test('app healthcheck uses /health/live endpoint',
        hcTest.includes('/health/live'),
        'app healthcheck should use /health/live endpoint');
      test('app healthcheck uses curl',
        hcTest.includes('curl'),
        'app healthcheck should use curl command');
      test('app healthcheck checks localhost:3000',
        hcTest.includes('localhost:3000') || hcTest.includes('127.0.0.1:3000'),
        'app healthcheck should check localhost:3000');
    }
    
    if (kafka) {
      const kafkaInternalListener = parseListeners(getEnvValue(kafka, 'KAFKA_ADVERTISED_LISTENERS'));
      const appKafkaBroker = getEnvValue(app, 'KAFKA_BROKERS');
      
      if (kafkaInternalListener.internal && appKafkaBroker) {
        test('app uses kafka internal listener', appKafkaBroker === kafkaInternalListener.internal,
          `app KAFKA_BROKERS (${appKafkaBroker}) should match kafka internal listener (${kafkaInternalListener.internal})`);
      }
    }
  }

  const dockerfileCmd = getDockerfileCmd();
  test('Dockerfile has CMD instruction', !!dockerfileCmd,
    'Dockerfile should have CMD instruction');
  if (dockerfileCmd) {
    test('Dockerfile CMD is node dist/main',
      dockerfileCmd.includes('node') && dockerfileCmd.includes('dist/main'),
      `Dockerfile CMD should be "node dist/main", got ${dockerfileCmd}`);
  }
  test('Dockerfile installs curl (for healthcheck)', dockerfileHasCurl(),
    'Dockerfile should install curl using apk add for healthcheck to work');

  test('volumes.postgres_data declared', compose?.volumes?.postgres_data !== undefined,
    'postgres_data volume should be declared in top-level volumes');
  test('volumes.redis_data declared', compose?.volumes?.redis_data !== undefined,
    'redis_data volume should be declared in top-level volumes');

  console.log('Services detected:');
  const svcNames = Object.keys(compose?.services || {});
  for (const name of svcNames) {
    const svc = compose.services[name];
    console.log(`  - ${name}`);
    if (svc.environment) {
      const envCount = Array.isArray(svc.environment) 
        ? svc.environment.length 
        : Object.keys(svc.environment).length;
      if (envCount > 0) console.log(`    env vars: ${envCount}`);
    }
    if (svc.depends_on) {
      const deps = Array.isArray(svc.depends_on)
        ? svc.depends_on
        : Object.keys(svc.depends_on);
      console.log(`    depends on: ${deps.join(', ')}`);
    }
    if (svc.healthcheck) console.log(`    has healthcheck: yes`);
  }
  console.log('');

  for (const name of passed) {
    console.log(`✅ ${name}`);
  }
  for (const f of failed) {
    console.log(`❌ ${f.name}`);
    console.log(`   ${f.message}`);
  }

  console.log(`\n${'='.repeat(50)}`);
  console.log(`Results: ${passed.length} passed, ${failed.length} failed`);
  console.log(`${'='.repeat(50)}\n`);

  if (failed.length > 0) {
    console.log('FAILURES:');
    for (const f of failed) {
      console.log(`  - ${f.name}: ${f.message}`);
    }
    console.log('');
    process.exit(1);
  } else {
    console.log('✅ All docker-compose.yml validation checks passed!');
    process.exit(0);
  }
}

runValidation();
