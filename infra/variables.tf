variable "aws_region" {
  description = "Región AWS"
  type        = string
  default     = "us-east-1"
}

variable "apellido" {
  description = "Apellido del estudiante (en minúsculas, sin espacios)"
  type        = string
  default     = "quispecamila"
}

variable "alumno_tag" {
  description = "Valor del tag Alumno (apellido-nombre)"
  type        = string
  default     = "quispe-camila"
}
