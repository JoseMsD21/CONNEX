# CONNEX — SQL Server Setup Script
# Crea el login connex_user, la base de datos connex_dev y concede permisos.
# Requiere: sqlcmd instalado y acceso de administrador a SQL Server (Windows Auth).
#
# Uso:
#   .\setup-db.ps1                          # usa JoseMsD21, puerto 1433
#   .\setup-db.ps1 -Server "localhost\SQLEXPRESS"
#   .\setup-db.ps1 -Server "JoseMsD21" -Password "MiOtraPassword"

param(
  [string]$Server   = "JoseMsD21",
  [string]$Database = "connex_dev",
  [string]$LoginUser = "connex_user",
  [string]$Password = "GF/FBHxJyksz/FMwyd9FudTr9p/Nacw/"
)

$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host "===============================" -ForegroundColor Cyan
Write-Host "  CONNEX — SQL Server Setup    " -ForegroundColor Cyan
Write-Host "===============================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Servidor  : $Server" -ForegroundColor Gray
Write-Host "Base datos: $Database" -ForegroundColor Gray
Write-Host "Login SQL : $LoginUser" -ForegroundColor Gray
Write-Host ""

# 1. Verificar que sqlcmd este disponible
$sqlcmdPath = Get-Command sqlcmd -ErrorAction SilentlyContinue
if (-not $sqlcmdPath) {
  Write-Host "ERROR: sqlcmd no encontrado." -ForegroundColor Red
  Write-Host "Instala las herramientas de linea de comando de SQL Server:" -ForegroundColor Yellow
  Write-Host "  winget install Microsoft.SqlServer.CommandLineUtilities" -ForegroundColor White
  exit 1
}
Write-Host "[1/5] sqlcmd encontrado en: $($sqlcmdPath.Source)" -ForegroundColor Green

# 2. Probar conexion con Windows Authentication
Write-Host "[2/5] Probando conexion a $Server con Windows Authentication..." -ForegroundColor Yellow
$testOut = sqlcmd -S $Server -E -Q "SELECT 'OK' AS test" 2>&1
if ($LASTEXITCODE -ne 0) {
  Write-Host "ERROR: No se pudo conectar a $Server." -ForegroundColor Red
  Write-Host "Verifica que SQL Server este corriendo y que tienes acceso de sysadmin." -ForegroundColor Yellow
  Write-Host "Detalle: $testOut" -ForegroundColor DarkRed
  Write-Host ""
  Write-Host "Si usas la instancia SQLEXPRESS, ejecuta con:" -ForegroundColor Yellow
  Write-Host "  .\setup-db.ps1 -Server 'JoseMsD21\SQLEXPRESS'" -ForegroundColor White
  exit 1
}
Write-Host "    Conexion exitosa." -ForegroundColor Green

# 3. Habilitar autenticacion mixta (SQL + Windows) y crear la base de datos
Write-Host "[3/5] Habilitando Mixed Mode Authentication y creando base de datos..." -ForegroundColor Yellow

$sqlSetupDb = @"
-- Enable Mixed Mode auth (requires SQL Server service restart after)
EXEC xp_instance_regwrite
  N'HKEY_LOCAL_MACHINE',
  N'Software\Microsoft\MSSQLServer\MSSQLServer',
  N'LoginMode', REG_DWORD, 2;

-- Create database if not exists
IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = N'$Database')
BEGIN
  CREATE DATABASE [$Database];
  PRINT 'Base de datos $Database creada.';
END
ELSE
  PRINT 'Base de datos $Database ya existe.';
"@

sqlcmd -S $Server -E -Q $sqlSetupDb 2>&1 | ForEach-Object { Write-Host "    $_" -ForegroundColor Gray }
if ($LASTEXITCODE -ne 0) {
  Write-Host "ADVERTENCIA: Algunos pasos fallaron (puede que ya existan). Continuando..." -ForegroundColor Yellow
}

# 4. Crear o actualizar el login SQL connex_user
Write-Host "[4/5] Creando o actualizando login SQL '$LoginUser'..." -ForegroundColor Yellow

# Escapar comillas simples en la password para SQL
$escapedPass = $Password -replace "'", "''"

$sqlCreateLogin = @"
IF NOT EXISTS (SELECT name FROM sys.server_principals WHERE name = N'$LoginUser')
BEGIN
  CREATE LOGIN [$LoginUser] WITH PASSWORD = N'$escapedPass', CHECK_POLICY = OFF;
  PRINT 'Login $LoginUser creado.';
END
ELSE
BEGIN
  ALTER LOGIN [$LoginUser] WITH PASSWORD = N'$escapedPass';
  PRINT 'Password de $LoginUser actualizada.';
END
"@

sqlcmd -S $Server -E -Q $sqlCreateLogin 2>&1 | ForEach-Object { Write-Host "    $_" -ForegroundColor Gray }
if ($LASTEXITCODE -ne 0) {
  Write-Host "ERROR al crear el login." -ForegroundColor Red
  exit 1
}

# 5. Crear usuario en la base de datos y asignar rol db_owner
Write-Host "[5/5] Creando usuario en '$Database' y asignando permisos..." -ForegroundColor Yellow

$sqlGrantPerms = @"
USE [$Database];

IF NOT EXISTS (SELECT name FROM sys.database_principals WHERE name = N'$LoginUser')
BEGIN
  CREATE USER [$LoginUser] FOR LOGIN [$LoginUser];
  PRINT 'Usuario $LoginUser creado en $Database.';
END
ELSE
  PRINT 'Usuario $LoginUser ya existe en $Database.';

ALTER ROLE db_owner ADD MEMBER [$LoginUser];
PRINT 'Rol db_owner asignado a $LoginUser.';
"@

sqlcmd -S $Server -E -Q $sqlGrantPerms 2>&1 | ForEach-Object { Write-Host "    $_" -ForegroundColor Gray }
if ($LASTEXITCODE -ne 0) {
  Write-Host "ERROR al asignar permisos." -ForegroundColor Red
  exit 1
}

# Resultado final
Write-Host ""
Write-Host "===============================" -ForegroundColor Green
Write-Host "  Setup completado con exito   " -ForegroundColor Green
Write-Host "===============================" -ForegroundColor Green
Write-Host ""
Write-Host "IMPORTANTE: Reinicia el servicio de SQL Server para que" -ForegroundColor Yellow
Write-Host "Mixed Mode Authentication tome efecto:" -ForegroundColor Yellow
Write-Host ""
Write-Host "  Get-Service -Name 'MSSQL*' | Restart-Service -Force" -ForegroundColor White
Write-Host ""
Write-Host "O desde SQL Server Configuration Manager > SQL Server Services" -ForegroundColor Gray
Write-Host "  -> clic derecho en 'SQL Server (...)' -> Restart" -ForegroundColor Gray
Write-Host ""
Write-Host "Luego inicia el backend de CONNEX normalmente:" -ForegroundColor Yellow
Write-Host "  cd backend && npm run dev" -ForegroundColor White
Write-Host ""
