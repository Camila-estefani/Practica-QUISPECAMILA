# Andes Market – Amazon EKS · AP7

> **Alumno:** _[Tu nombre completo]_  
> **Código:** _[Tu código de estudiante]_  
> **Curso:** Kubernetes y DevOps – S09 / AP7  
> **Video:** _[Enlace YouTube no listado / Google Drive]_

---

## Arquitectura

```
Internet → ALB (subred pública)
               ↓
         Ingress (alb)
        /            \
   /api/*          /*
  API pods      Frontend pods
  (Deployment)  (Deployment)
       ↓
   DB (StatefulSet)
   PostgreSQL + EBS gp3
```

Todos los nodos, pods y la DB viven en **subredes privadas**.  
Solo el ALB y el NAT Gateway están en subredes públicas.

---

## Requisitos

| Herramienta | Versión mínima |
|-------------|----------------|
| AWS CLI     | v2             |
| Terraform   | ≥ 1.6          |
| kubectl     | misma versión menor que el clúster |
| Helm        | 3              |
| Docker      | 24+            |
| k6 (carga)  | 0.50+          |

---

## 1 · Desplegar la infraestructura

```bash
# 1. Clona el repo
git clone https://github.com/<tu-usuario>/andes-eks-<apellido>.git
cd andes-eks-<apellido>

# 2. Configura variables
cd infra
cp terraform.tfvars.example terraform.tfvars
# Edita terraform.tfvars con tu apellido y región

# 3. Descarga la política IAM del ALB Controller
curl -o alb-iam-policy.json \
  https://raw.githubusercontent.com/kubernetes-sigs/aws-load-balancer-controller/v2.7.2/docs/install/iam_policy.json

# 4. Inicializa y despliega
terraform init
terraform plan
terraform apply -auto-approve

# 5. Configura kubectl
aws eks update-kubeconfig \
  --region us-east-1 \
  --name andes-eks-<apellido>

kubectl get nodes -o wide
```

---

## 2 · Publicar imágenes en ECR

```bash
# Variables (reemplaza con tus valores)
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
APELLIDO=<apellido>
REGION=us-east-1

# Login ECR
aws ecr get-login-password --region $REGION \
  | docker login --username AWS \
    --password-stdin $ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com

# Build & push API
docker build -t andes-api apps/api/
docker tag andes-api:latest \
  $ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/andes-api-$APELLIDO:v1.0.0
docker push $ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/andes-api-$APELLIDO:v1.0.0

# Build & push Frontend
docker build -t andes-frontend apps/frontend/
docker tag andes-frontend:latest \
  $ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/andes-frontend-$APELLIDO:v1.0.0
docker push $ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/andes-frontend-$APELLIDO:v1.0.0
```

---

## 3 · Desplegar la aplicación

```bash
# Edita k8s/05-api-deployment.yaml y k8s/06-frontend-deployment.yaml
# Reemplaza <ACCOUNT_ID> y <APELLIDO> con los valores reales

kubectl apply -f k8s/00-namespace.yaml
kubectl apply -f k8s/01-storage-class.yaml
kubectl apply -f k8s/02-secret.yaml
kubectl apply -f k8s/03-configmap.yaml
kubectl apply -f k8s/04-db-statefulset.yaml
kubectl wait --for=condition=ready pod/db-0 -n andes-prod --timeout=120s
kubectl apply -f k8s/05-api-deployment.yaml
kubectl apply -f k8s/06-frontend-deployment.yaml
kubectl apply -f k8s/07-ingress.yaml
kubectl apply -f k8s/08-hpa.yaml

kubectl get all -n andes-prod
```

---

## 4 · Verificar exposición

```bash
# Obtener URL del ALB (tarda ~2-3 min en provisionar)
kubectl get ingress -n andes-prod

# Probar
ALB_URL=$(kubectl get ingress andes-ingress -n andes-prod \
  -o jsonpath='{.status.loadBalancer.ingress[0].hostname}')

curl http://$ALB_URL/api/products
curl -X POST http://$ALB_URL/api/products \
  -H "Content-Type: application/json" \
  -d '{"name":"Lomo Saltado","price":25.90,"stock":100}'
```

---

## 5 · Prueba de carga (HPA)

```bash
ALB_URL=<tu-alb-url>

# Con k6
k6 run --env ALB_URL=http://$ALB_URL load-test/load-test.js

# Monitorear en otra terminal
kubectl get hpa -n andes-prod -w
```

---

## 6 · Actualización sin cortes (v1.1.0)

```bash
# 1. Modifica apps/api/src/index.js: cambia APP_VERSION a 1.1.0
# 2. Construye y sube la nueva imagen
docker build -t $ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/andes-api-$APELLIDO:v1.1.0 apps/api/
docker push $ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/andes-api-$APELLIDO:v1.1.0

# 3. Mientras corre un loop de curl en otra terminal:
while true; do curl -s http://$ALB_URL/api/products | jq .version; sleep 0.5; done

# 4. Actualiza
kubectl set image deployment/api \
  api=$ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/andes-api-$APELLIDO:v1.1.0 \
  -n andes-prod
kubectl rollout status deployment/api -n andes-prod
```

---

## 7 · Rollback

```bash
# Desplegar imagen rota (v1.2.0 inexistente)
kubectl set image deployment/api \
  api=$ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/andes-api-$APELLIDO:v1.2.0 \
  -n andes-prod

# Observar el fallo
kubectl rollout status deployment/api -n andes-prod
kubectl get pods -n andes-prod
kubectl describe pod <pod-name> -n andes-prod

# Revertir
kubectl rollout undo deployment/api -n andes-prod
kubectl rollout history deployment/api -n andes-prod
```

---

## 8 · CI/CD – Configuración

En tu repositorio de GitHub, configura:

**Variables** (`Settings → Variables → Actions`):
- `APELLIDO` → tu apellido

**Secrets** (`Settings → Secrets → Actions`):
- `AWS_ROLE_ARN` → ARN del rol IAM que GitHub puede asumir via OIDC

Rol IAM para GitHub Actions OIDC: crea un rol con trust policy hacia  
`token.actions.githubusercontent.com` y permisos de ECR + EKS.

---

## 9 · Destruir todo

```bash
# Eliminar recursos de K8s (libera ALB y volúmenes)
kubectl delete namespace andes-prod
kubectl delete storageclass gp3

# Esperar ~2 min para que AWS libere el ALB, luego:
cd infra
terraform destroy -auto-approve
```

**Verificar que no queda nada:**
- Consola AWS → EC2 → Load Balancers (vacío)
- Consola AWS → VPC → NAT Gateways (terminados)
- Consola AWS → EBS → Volumes (ninguno en use)

---

## Costo estimado

| Recurso | Costo aprox/día |
|---------|----------------|
| EKS Control Plane | $0.10/h → ~$2.40/día |
| 2× t3.small | $0.023/h c/u → ~$1.10/día |
| NAT Gateway | $0.045/h → ~$1.08/día |
| ALB | $0.008/h → ~$0.19/día |
| EBS gp3 5Gi | ~$0.013/día |
| **Total aprox.** | **~$5 USD/día** |

> Con los créditos de AWS Free Tier (~$100–200), el ambiente aguanta ~20–40 días encendido. **Destruir al terminar cada sesión de trabajo.**
