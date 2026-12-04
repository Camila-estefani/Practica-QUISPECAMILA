output "cluster_name" {
  description = "Nombre del clúster EKS"
  value       = module.eks.cluster_name
}

output "cluster_endpoint" {
  description = "Endpoint del API Server"
  value       = module.eks.cluster_endpoint
}

output "cluster_certificate_authority_data" {
  description = "CA del clúster"
  value       = module.eks.cluster_certificate_authority_data
  sensitive   = true
}

output "oidc_provider_arn" {
  description = "ARN del proveedor OIDC (para IRSA)"
  value       = module.eks.oidc_provider_arn
}

output "vpc_id" {
  description = "ID de la VPC"
  value       = module.vpc.vpc_id
}

output "public_subnets" {
  description = "Subredes públicas"
  value       = module.vpc.public_subnets
}

output "private_subnets" {
  description = "Subredes privadas"
  value       = module.vpc.private_subnets
}

output "ecr_frontend_url" {
  description = "URL del repositorio ECR para el frontend"
  value       = aws_ecr_repository.frontend.repository_url
}

output "ecr_api_url" {
  description = "URL del repositorio ECR para la API"
  value       = aws_ecr_repository.api.repository_url
}

output "alb_controller_role_arn" {
  description = "ARN del rol IAM para el AWS Load Balancer Controller"
  value       = aws_iam_role.alb_controller.arn
}
