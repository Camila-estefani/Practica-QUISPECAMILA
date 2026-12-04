# 🏔️ Andes Market — Amazon EKS

<div align="center">

![AWS](https://img.shields.io/badge/AWS-EKS-orange?logo=amazon-aws)
![Terraform](https://img.shields.io/badge/IaC-Terraform-purple?logo=terraform)
![Kubernetes](https://img.shields.io/badge/Kubernetes-1.31-blue?logo=kubernetes)
![CI/CD](https://img.shields.io/badge/CI%2FCD-GitHub%20Actions-black?logo=github-actions)

</div>

---

| Campo           | Detalle                                      |
|-----------------|----------------------------------------------|
| **Alumno**      | Quispe Estefanía Camila                      |
| **N° de orden** | 18                                           |
| **Curso**       | Kubernetes y DevOps                          |
| **Sesión**      | S09 · AP7                                    |
| **Clúster**     | `andes-eks-quispe`                           |
| **Región AWS**  | `us-east-1`                                  |
| **Video**       | _(agrega el enlace de YouTube/Drive aquí)_   |

---

## 📐 Arquitectura

```
                        ┌─────────────────────────────────────────┐
                        │           VPC  10.0.0.0/16              │
                        │                                         │
   Internet             │  Subredes PÚBLICAS (us-east-1a / 1b)   │
   ─────────► IGW ─────►│  10.0.1.0/24 · 10.0.2.0/24            │
                        │          │                              │
                        │      ALB (internet-facing)             │
                        │          │                              │
                        │  ┌───────▼──────────────────────────┐  │
                        │  │   Subredes PRIVADAS               │  │
                        │  │   10.0.10.0/24 · 10.0.11.0/24   │  │
                        │  │                                   │  │
                        │  │  Ingress (alb)                    │  │
                        │  │   /api/* ──► API pods (Node.js)   │  │
                        │  │   /*     ──► Frontend pods (Nginx) │  │
                        │  │                │                   │  │
                        │  │            DB pod                  │  │
                        │  │          (PostgreSQL)              │  │
                        │  │          StatefulSet               │  │
                        │  │          PVC EBS gp3 5Gi           │  │
                        │  └───────────────────────────────────┘  │
                        │          │                              │
                        │      NAT Gateway (único)               │
                        │          │                              │
                        └──────────┼──────────────────────────────┘
                                   │
                              Amazon ECR
                           (imágenes Docker)
```

**Regla de seguridad:** solo el ALB y el NAT Gateway viven en subredes públicas. Los nodos, los pods y la base de datos nunca tienen IP pública.

---

## 🗂️ Estructura del repositorio

```
andes-eks-quispe/
│
├── infra/                          # Infraestructura como Código (Terraform)
│   ├── main.tf                     # VPC, EKS, ECR, IAM/IRSA
│   ├── helm.tf                     # metrics-server + AWS Load Balancer Controller
│   ├── variables.tf                # Variables del módulo
│   ├── outputs.tf                  # Outputs: URLs, ARNs, IDs
│   └── terraform.tfvars.example    # Plantilla de variables (renombrar y completar)
│
├── apps/
│   ├── api/                        # API REST — Node.js + Express
│   │   ├── src/index.js            # Endpoints: GET /api/products, POST /api/products
│   │   ├── Dockerfile              # Multi-stage, usuario no-root
│   │   └── package.json
│   └── frontend/                   # Frontend estático — Nginx
│       ├── index.html              # SPA con fetch a /api/products
│       ├── nginx.conf              # Configuración Nginx
│       └── Dockerfile              # Multi-stage, usuario no-root
│
├── k8s/                            # Manifiestos Kubernetes (namespace: andes-prod)
│   ├── 00-namespace.yaml           # Namespace andes-prod
│   ├── 01-storage-class.yaml       # StorageClass gp3 (EBS CSI)
│   ├── 02-secret.yaml              # Credenciales PostgreSQL (base64)
│   ├── 03-configmap.yaml           # Configuración de la API
│   ├── 04-db-statefulset.yaml      # PostgreSQL StatefulSet + Service headless + PVC 5Gi
│   ├── 05-api-deployment.yaml      # API Deployment (2 réplicas) + Service ClusterIP
│   ├── 06-frontend-deployment.yaml # Frontend Deployment (2 réplicas) + Service ClusterIP
│   ├── 07-ingress.yaml             # Ingress ALB (rutas / y /api)
│   └── 08-hpa.yaml                 # HPA: min 2 · max 6 · target 60% CPU
│
├── .github/
│   └── workflows/
│       └── deploy.yml              # Pipeline CI/CD con OIDC (sin llaves fijas)
│
├── load-test/
│   ├── load-test.js                # Script k6 (4 min, rampa hasta 100 usuarios)
│   └── run-hey.sh                  # Alternativa con 'hey'
│
└── docs/                           # Informe PDF y diagrama (a completar)
```

---

## 🛠️ Requisitos previos

Instala estas herramientas antes de empezar:

| Herramienta | Versión | Instalación |
|---|---|---|
| AWS CLI v2 | ≥ 2.x | [docs.aws.amazon.com](https://docs.aws.amazon.com/cli/latest/userguide/install-cliv2.html) |
| Terraform | ≥ 1.6 | [developer.hashicorp.com](https://developer.hashicorp.com/terraform/install) |
| kubectl | 1.31.x | [kubernetes.io](https://kubernetes.io/docs/tasks/tools/) |
| Helm | ≥ 3 | [helm.sh](https://helm.sh/docs/intro/install/) |
| Docker | ≥ 24 | [docs.docker.com](https://docs.docker.com/get-docker/) |
| k6 | ≥ 0.50 | [k6.io](https://k6.io/docs/get-started/installation/) |

Configura tus credenciales AWS:

```bash
aws configure
# AWS Access Key ID: <tu key>
# AWS Secret Access Key: <tu secret>
# Default region: us-east-1
# Default output: json
```

---

## 🚀 Despliegue paso a paso

### Fase 1 · Infraestructura con Terraform

```bash
# 1. Entra a la carpeta infra
cd infra

# 2. Descarga la política IAM oficial del AWS Load Balancer Controller
curl -o alb-iam-policy.json \
  https://raw.githubusercontent.com/kubernetes-sigs/aws-load-balancer-controller/v2.7.2/docs/install/iam_policy.json

# 3. Crea tu archivo de variables (NO lo subas al repo, ya está en .gitignore)
cp terraform.tfvars.example terraform.tfvars
# El archivo ya tiene apellido=quispe y alumno_tag=quispe-camila

# 4. Inicializa Terraform y descarga los módulos
terraform init

# 5. Revisa el plan antes de aplicar
terraform plan

# 6. Crea toda la infraestructura (~15 min)
terraform apply -auto-approve
```

> 💡 Terraform crea: VPC con 2 AZs, Internet Gateway, NAT Gateway (único), 4 subredes etiquetadas, clúster EKS `andes-eks-quispe`, node group con 2× t3.small, provider OIDC, 2 repositorios ECR con escaneo de vulnerabilidades, IAM role para el ALB Controller (IRSA), metrics-server y AWS Load Balancer Controller vía Helm.

### Fase 2 · Conectar kubectl al clúster

```bash
aws eks update-kubeconfig \
  --region us-east-1 \
  --name andes-eks-quispe

# Verificar nodos Ready
kubectl get nodes -o wide
```

Salida esperada:
```
NAME            STATUS   ROLES    AGE   VERSION   INTERNAL-IP   ...
ip-10-0-10-xx   Ready    <none>   2m    v1.31.x   10.0.10.xx
ip-10-0-11-xx   Ready    <none>   2m    v1.31.x   10.0.11.xx
```

### Fase 3 · Publicar imágenes en ECR

```bash
# Variables
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
REGION=us-east-1

# Login ECR
aws ecr get-login-password --region $REGION \
  | docker login --username AWS \
    --password-stdin $ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com

# ── API ──────────────────────────────────────────────────────────────
docker build -t andes-api apps/api/

docker tag andes-api:latest \
  $ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/andes-api-quispe:v1.0.0

docker push \
  $ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/andes-api-quispe:v1.0.0

# ── Frontend ─────────────────────────────────────────────────────────
docker build -t andes-frontend apps/frontend/

docker tag andes-frontend:latest \
  $ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/andes-frontend-quispe:v1.0.0

docker push \
  $ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/andes-frontend-quispe:v1.0.0
```

### Fase 4 · Desplegar la aplicación en Kubernetes

Antes de aplicar, reemplaza `<ACCOUNT_ID>` en los archivos de Deployment:

```bash
# En k8s/05-api-deployment.yaml y k8s/06-frontend-deployment.yaml
# cambia <ACCOUNT_ID> por el ID real de tu cuenta AWS
# Puedes obtenerlo con:
echo $ACCOUNT_ID
```

Luego aplica los manifiestos en orden:

```bash
kubectl apply -f k8s/00-namespace.yaml
kubectl apply -f k8s/01-storage-class.yaml
kubectl apply -f k8s/02-secret.yaml
kubectl apply -f k8s/03-configmap.yaml
kubectl apply -f k8s/04-db-statefulset.yaml

# Espera a que PostgreSQL esté listo antes de arrancar la API
kubectl wait --for=condition=ready pod/db-0 \
  -n andes-prod --timeout=180s

kubectl apply -f k8s/05-api-deployment.yaml
kubectl apply -f k8s/06-frontend-deployment.yaml
kubectl apply -f k8s/07-ingress.yaml
kubectl apply -f k8s/08-hpa.yaml

# Verificar que todo esté corriendo
kubectl get all -n andes-prod
```

### Fase 5 · Obtener la URL del ALB

El ALB tarda ~2–3 minutos en provisionar. Cuando esté listo:

```bash
kubectl get ingress andes-ingress -n andes-prod

ALB_URL=$(kubectl get ingress andes-ingress -n andes-prod \
  -o jsonpath='{.status.loadBalancer.ingress[0].hostname}')

echo "Frontend: http://$ALB_URL"
echo "API:      http://$ALB_URL/api/products"
```

Prueba rápida:

```bash
# Listar productos (vacío al inicio)
curl http://$ALB_URL/api/products

# Crear un producto
curl -X POST http://$ALB_URL/api/products \
  -H "Content-Type: application/json" \
  -d '{"name":"Lomo Saltado","price":25.90,"stock":100}'

# Verificar que se guardó
curl http://$ALB_URL/api/products
```

---

## ⚡ Prueba de carga y escalado (HPA)

Abre **dos terminales** simultáneas:

**Terminal 1 — monitorear el HPA:**
```bash
kubectl get hpa api-hpa -n andes-prod -w
```

**Terminal 2 — lanzar la carga:**
```bash
# Con k6 (recomendado)
k6 run --env ALB_URL=http://$ALB_URL load-test/load-test.js

# O con hey (más simple)
bash load-test/run-hey.sh http://$ALB_URL
```

Qué esperar:
1. Los pods de API escalan de 2 → hasta 6 réplicas cuando CPU supera el 60%
2. Al terminar la carga, el HPA espera ~2 min y baja gradualmente de vuelta a 2

---

## 🔄 Actualización sin cortes (Rolling Update)

### Publicar v1.1.0

```bash
# 1. Modifica apps/api/src/index.js
#    Cambia APP_VERSION a '1.1.0' en la línea: const VERSION = ...

# 2. Construir y subir
docker build -t $ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/andes-api-quispe:v1.1.0 apps/api/
docker push $ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/andes-api-quispe:v1.1.0

# 3. En otra terminal, correr loop de curl para verificar que no hay cortes:
while true; do
  curl -s http://$ALB_URL/api/products | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('version','?'))"
  sleep 0.3
done

# 4. Actualizar el Deployment (con maxUnavailable:0, maxSurge:1 — sin cortes)
kubectl set image deployment/api \
  api=$ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/andes-api-quispe:v1.1.0 \
  -n andes-prod

kubectl rollout status deployment/api -n andes-prod
```

### Simular fallo y rollback

```bash
# 1. Desplegar una imagen inexistente (v1.2.0)
kubectl set image deployment/api \
  api=$ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/andes-api-quispe:v1.2.0 \
  -n andes-prod

# 2. Observar el fallo
kubectl rollout status deployment/api -n andes-prod
kubectl get pods -n andes-prod
kubectl describe pod <nombre-del-pod-roto> -n andes-prod
# Buscar: ErrImagePull o ImagePullBackOff

# 3. Revertir a la versión anterior
kubectl rollout undo deployment/api -n andes-prod

# 4. Ver el historial completo
kubectl rollout history deployment/api -n andes-prod
```

---

## 🔁 CI/CD — GitHub Actions

El pipeline en `.github/workflows/deploy.yml` se activa en cada `push` a `main` cuando hay cambios en `apps/api/`.

**Flujo:**
```
push a main
    │
    ▼
Checkout del código
    │
    ▼
Autenticación AWS con OIDC (sin llaves fijas)
    │
    ▼
Login a Amazon ECR
    │
    ▼
docker build + docker push (tag = commit SHA)
    │
    ▼
aws eks update-kubeconfig
    │
    ▼
kubectl set image → kubectl rollout status
```

**Configuración necesaria en GitHub:**

1. Crea un rol IAM en AWS con trust policy hacia GitHub OIDC:
   - Proveedor: `token.actions.githubusercontent.com`
   - Permisos: `AmazonEC2ContainerRegistryPowerUser` + `AmazonEKSClusterPolicy`

2. En el repo → Settings → Secrets → Actions:
   - `AWS_ROLE_ARN` → ARN del rol que creaste

---

## 📊 Observabilidad

Ver logs de la API en tiempo real:

```bash
kubectl logs -f -l app=api -n andes-prod --all-containers

# O un pod específico
kubectl logs <nombre-pod-api> -n andes-prod
```

Ver métricas de consumo:

```bash
kubectl top nodes
kubectl top pods -n andes-prod
```

Ver estado del HPA con métricas actuales:

```bash
kubectl describe hpa api-hpa -n andes-prod
```

---

## 💣 Destruir todo (obligatorio al terminar)

Sigue este orden para evitar recursos huérfanos:

```bash
# 1. Eliminar el namespace libera el ALB y los volúmenes EBS
kubectl delete namespace andes-prod
kubectl delete storageclass gp3

# 2. Esperar ~2 min a que AWS libere el ALB, luego destruir con Terraform
cd infra
terraform destroy -auto-approve
```

**Verificar que no queda nada (consola AWS):**

| Servicio | Qué verificar |
|---|---|
| EC2 → Load Balancers | Lista vacía |
| VPC → NAT Gateways | Estado: Deleted |
| EC2 → Volumes (EBS) | Sin volúmenes `in-use` |
| EKS | Sin clústeres |
| ECR | Puedes dejar los repos o borrarlos manualmente |

---

## 💰 Costo estimado

| Recurso | Costo por hora | Costo por día |
|---|---|---|
| EKS Control Plane | $0.10 | ~$2.40 |
| 2× t3.small (nodos) | $0.023 c/u | ~$1.10 |
| NAT Gateway | $0.045 | ~$1.08 |
| ALB | $0.008 | ~$0.19 |
| EBS gp3 (5 Gi) | — | ~$0.02 |
| **Total** | | **~$4.80 USD/día** |

Con ~$200 en créditos: aproximadamente **40 días** de ambiente activo.  
**Destruye siempre al terminar cada sesión.**

---

## ❓ Preguntas de comprensión (resumen)

1. **NAT Gateway:** los nodos están en subredes privadas para que no sean accesibles desde Internet; el NAT Gateway les permite salir a Internet (descargar imágenes, llamar APIs AWS) sin tener IP pública. Sin él, los nodos no pueden hacer pull de imágenes ni comunicarse con el plano de control de EKS.

2. **HPA sin CPU requests:** sin `requests.cpu` en el Deployment, el HPA no puede calcular el porcentaje de utilización y se queda en estado `unknown`. No escala.

3. **Borrar el pod de DB:** el StatefulSet lo recrea automáticamente. El PVC (volumen EBS) persiste independientemente del pod, por lo que los datos no se pierden.

4. **readinessProbe vs livenessProbe:** `readinessProbe` decide si el pod recibe tráfico (si falla, el Service lo saca de rotación). `livenessProbe` decide si el pod está vivo (si falla, kubelet lo reinicia). Configurar mal el readiness deja pods que no sirven recibiendo tráfico; configurar mal el liveness reinicia pods sanos en bucle.

5. **IRSA/OIDC vs llaves fijas:** las llaves de acceso pueden filtrarse (logs, variables de entorno, repositorios). IRSA asigna permisos directamente al pod/ServiceAccount mediante tokens temporales firmados por AWS, sin ninguna credencial de larga duración.

6. **Costo 24/7 un mes:** ~$144 USD/mes. Para reducirlo: (a) usar Spot Instances para los nodos (~70% menos), (b) apagar el clúster fuera del horario de trabajo con `eksctl scale nodegroup --nodes=0`.

---

## 📎 Recursos oficiales

- [Amazon EKS User Guide](https://docs.aws.amazon.com/eks/latest/userguide/)
- [EKS Best Practices Guide](https://aws.github.io/aws-eks-best-practices/)
- [AWS Load Balancer Controller](https://kubernetes-sigs.github.io/aws-load-balancer-controller/)
- [terraform-aws-modules/eks](https://registry.terraform.io/modules/terraform-aws-modules/eks/aws/latest)
- [Kubernetes HPA Docs](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/)
- [k6 Load Testing](https://k6.io/docs/)
