# Build context = backend/
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY CHR.Nexus.Api/CHR.Nexus.Api.csproj CHR.Nexus.Api/
RUN dotnet restore CHR.Nexus.Api/CHR.Nexus.Api.csproj
COPY CHR.Nexus.Api/ CHR.Nexus.Api/
RUN dotnet publish CHR.Nexus.Api/CHR.Nexus.Api.csproj -c Release --no-restore -o /out

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
# tzdata: TZ below; fontconfig + libfontconfig1: QuestPDF/SkiaSharp font lookup
RUN apt-get update \
 && apt-get install -y --no-install-recommends tzdata fontconfig libfontconfig1 \
 && rm -rf /var/lib/apt/lists/*
ENV TZ=Asia/Bangkok \
    ASPNETCORE_HTTP_PORTS=8080
WORKDIR /app
COPY --from=build /out .
# fresh named volume mounted at /data inherits app ownership (compose sets Storage__Root etc under /data)
RUN mkdir -p /data && chown app:app /data
USER app
EXPOSE 8080
ENTRYPOINT ["dotnet", "CHR.Nexus.Api.dll"]
