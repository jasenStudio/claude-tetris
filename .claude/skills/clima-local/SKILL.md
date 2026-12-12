---
name: clima-local
description: Obtiene el clima actual y el pronóstico de los próximos días para Barranquilla, Atlántico, Colombia por defecto (o una ciudad indicada). Usar cuando pida "clima", "tiempo", "temperatura", "¿va a llover?", "weather" o el pronóstico.
argument-hint: "[ciudad opcional]"
allowed-tools: Bash(curl:*)
---

# Clima local

Consulta el clima con wttr.in (sin API key, sin dependencias).

## Pasos

1. Ubicación:
   - Si hay argumento (`$ARGUMENTS`), úsalo como ciudad. Reemplaza espacios por `+`.
   - Si no, usa por defecto `Barranquilla,Atlantico,Colombia` (Barranquilla, departamento del Atlántico).
2. Ejecuta:

   ```bash
   curl -s --max-time 10 "https://wttr.in/<CIUDAD>?format=j1&lang=es"
   ```

   Por defecto: `https://wttr.in/Barranquilla,Atlantico,Colombia?format=j1&lang=es`.
3. Del JSON extrae:
   - `nearest_area[0]`: `areaName[0].value`, `country[0].value` (ubicación detectada).
   - `current_condition[0]`: `temp_C`, `FeelsLikeC`, `humidity`, `windspeedKmph`, `winddir16Point`, `precipMM`, `lang_es[0].value` (o `weatherDesc[0].value`).
   - `weather[0..2]`: `date`, `mintempC`, `maxtempC`, y `hourly[*].chanceofrain` (máximo del día).
4. Responde en español, breve, en este formato:

   ```
   📍 <Ciudad, País>
   Ahora: <temp>°C (sensación <feels>°C), <descripción>
   Humedad <h>% · Viento <v> km/h <dir> · Precip. <mm> mm
   Hoy <min>–<max>°C, lluvia <p>% · Mañana ... · Pasado ...
   ```

## Notas

- Unidades métricas (°C, km/h, mm).
- Si `curl` falla o devuelve algo que no es JSON, dilo y sugiere indicar la ciudad explícitamente. No inventes datos.
- wttr.in devuelve en `areaName` un barrio/zona cercana (ej. "Ciudad Jardin"), no la ciudad. Si no se pasó ciudad, muestra "Barranquilla, Atlántico" en 📍 (verifica `region` = Atlantico).
- Solo se envía la ciudad a wttr.in (más la IP implícita de la petición); no incluir otros datos del usuario.
