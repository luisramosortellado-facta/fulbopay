# FulboPay Handoff

## Objetivo

FulboPay es una webapp mobile-first para organizar pagos de partidos de futbol amateur. No usa backend: el estado se guarda en `localStorage` del navegador.

## Ubicacion local

```txt
C:\Users\luisr\WebApps\FulboPay
```

## GitHub

```txt
https://github.com/luisramosortellado-facta/fulbopay
```

Branch principal: `main`.

## Stack

- Next.js App Router
- React
- TypeScript
- CSS/Tailwind segun la base del proyecto
- Vercel para deploy
- `localStorage` para persistencia local

## Funcionalidad actual

- Configuracion del partido: nombre, costo por hora, horas y datos de transferencia.
- Calculo automatico del total de cancha.
- Alta, edicion, eliminacion y marcado rapido de participantes.
- Resumen financiero con total, recaudado, pendiente, jugadores y progreso.
- Alerta visual cuando lo recaudado supera el costo total.
- Limpieza completa del partido con confirmacion.

## Comandos

```bash
npm install
npm run dev
npm run lint
npm run build
```

## Notas de continuidad

- No hay base de datos ni variables de entorno obligatorias.
- Para retomar sin IA: clonar el repo, ejecutar `npm install`, luego `npm run dev`.
- Antes de cambios grandes, confirmar que `git status` este limpio y que `main` este sincronizado con `origin/main`.
