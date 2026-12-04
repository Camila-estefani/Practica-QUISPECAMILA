#!/usr/bin/env bash
# Alternativa con 'hey' (más simple que k6)
# Instalar: go install github.com/rakyll/hey@latest
# Uso: bash load-test/run-hey.sh http://<tu-alb-url>

ALB_URL="${1:-http://localhost:3000}"

echo "=== Prueba de carga: 180 s, 50 workers ==="
echo "Target: ${ALB_URL}/api/products"
echo ""

hey -z 180s -c 50 -m GET "${ALB_URL}/api/products"
