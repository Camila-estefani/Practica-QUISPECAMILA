/**
 * Script de prueba de carga para k6
 * Uso:
 *   k6 run --env ALB_URL=http://<tu-alb-url> load-test/load-test.js
 *
 * Instalar k6: https://k6.io/docs/getting-started/installation/
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';

const errorRate = new Rate('errors');

export const options = {
  stages: [
    { duration: '1m', target: 50  },  // Rampa: 0 → 50 usuarios en 1 min
    { duration: '2m', target: 100 },  // Pico: 100 usuarios durante 2 min
    { duration: '1m', target: 0   },  // Bajada
  ],
  thresholds: {
    http_req_duration: ['p(95)<2000'],  // 95% de requests < 2 s
    errors:            ['rate<0.05'],   // Tasa de error < 5%
  },
};

const BASE_URL = `${__ENV.ALB_URL || 'http://localhost:3000'}`;

export default function () {
  // GET productos
  const getRes = http.get(`${BASE_URL}/api/products`);
  check(getRes, {
    'GET /api/products status 200': (r) => r.status === 200,
  }) || errorRate.add(1);

  sleep(0.5);

  // POST producto
  const payload = JSON.stringify({
    name:  `Producto-${Math.random().toString(36).slice(2, 8)}`,
    price: parseFloat((Math.random() * 100 + 1).toFixed(2)),
    stock: Math.floor(Math.random() * 50),
  });

  const postRes = http.post(`${BASE_URL}/api/products`, payload, {
    headers: { 'Content-Type': 'application/json' },
  });
  check(postRes, {
    'POST /api/products status 201': (r) => r.status === 201,
  }) || errorRate.add(1);

  sleep(1);
}
