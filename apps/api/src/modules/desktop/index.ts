/**
 * =============================================================================
 * MODULE: desktop — endpoints for FlipkartSuite.exe (operator desktop client)
 *
 * Purpose:
 *   The Windows EXE embeds the same web UI (data lives on VPS/local API).
 *   These routes give the shell a fast bootstrap + scoped sync summary so
 *   members only see their data and admins see everything (via ownerScope).
 *
 * Auth: same JWT as web (Member / Admin / Super Admin).
 * =============================================================================
 */
export { desktopRoutes as desktopRouter } from './desktop.routes';
