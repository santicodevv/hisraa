# =============================================================================
# Hisraa Backend (.NET 10 ASP.NET Core Web API) — Multi-stage Production Build
# Uso como API:
#   Usar infrastructure/deploy/compose.yml: API privada sin puertos publicados.
# Uso como pre-deploy (rol hisraa_staging_migrator o hisraa_production_migrator):
#   docker run --rm --env-file .env.migrator hisraa-api --migrate-and-seed
#   docker run --rm --env-file .env.bootstrap hisraa-api --bootstrap-platform-admin
# =============================================================================

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY Directory.Build.props ./
COPY Hisraa.slnx ./
COPY src/Hisraa.SharedKernel/Hisraa.SharedKernel.csproj src/Hisraa.SharedKernel/
COPY src/Hisraa.Modules/Hisraa.Modules.csproj src/Hisraa.Modules/
COPY src/Hisraa.Api/Hisraa.Api.csproj src/Hisraa.Api/

RUN dotnet restore src/Hisraa.Api/Hisraa.Api.csproj

COPY src/ src/

# El análisis de código y el estilo se validan en CI (con la .editorconfig de la raíz,
# que no entra en este contexto de build): la imagen solo compila.
RUN dotnet publish src/Hisraa.Api/Hisraa.Api.csproj \
    -c Release \
    -o /app/publish \
    --no-restore \
    /p:UseAppHost=false \
    /p:RunAnalyzers=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app

ENV ASPNETCORE_URLS=http://+:8080 \
    ASPNETCORE_ENVIRONMENT=Production \
    DOTNET_EnableDiagnostics=0

COPY --from=build /app/publish ./

USER app
EXPOSE 8080

ENTRYPOINT ["dotnet", "Hisraa.Api.dll"]
