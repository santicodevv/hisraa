# =============================================================================
# KNOROOMS Backend (.NET 10 ASP.NET Core Web API) — Multi-stage Production Build
# Uso como API:
#   docker run -p 8080:8080 --env-file .env.prod knorooms-api
# Uso como pre-deploy (con ConnectionStrings__DefaultConnection = knorooms_migrator):
#   docker run --rm --env-file .env.migrator knorooms-api --migrate-and-seed
#   docker run --rm --env-file .env.bootstrap knorooms-api --bootstrap-platform-admin
# =============================================================================

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY Directory.Build.props ./
COPY Knorooms.slnx ./
COPY src/Knorooms.SharedKernel/Knorooms.SharedKernel.csproj src/Knorooms.SharedKernel/
COPY src/Knorooms.Modules/Knorooms.Modules.csproj src/Knorooms.Modules/
COPY src/Knorooms.Api/Knorooms.Api.csproj src/Knorooms.Api/

RUN dotnet restore src/Knorooms.Api/Knorooms.Api.csproj

COPY src/ src/

RUN dotnet publish src/Knorooms.Api/Knorooms.Api.csproj \
    -c Release \
    -o /app/publish \
    --no-restore \
    /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app

ENV ASPNETCORE_URLS=http://+:8080 \
    ASPNETCORE_ENVIRONMENT=Production \
    DOTNET_EnableDiagnostics=0

COPY --from=build /app/publish ./

USER app
EXPOSE 8080

ENTRYPOINT ["dotnet", "Knorooms.Api.dll"]
