/**
 * HubAndHomeTeleport - Minecraft Bedrock Addon
 * Author: สัพพัญญู คำตุ้ม
 * Repository: https://github.com/sapphanyu/HubAndHomeTeleport-addon
 * Copyright (c) 2026 สัพพัญญู คำตุ้ม. All Rights Reserved.
 */

import { world } from "@minecraft/server";
import { DEFAULT_SETTINGS, LIMITS, PROP_KEYS } from "./config.js";

/**
 * Round a number to 2 decimal places for compact storage.
 * @param {number} value
 * @returns {number}
 */
function round2(value) {
    return Math.round(value * 100) / 100;
}

/**
 * Clamp a number between min and max; return fallback if not finite.
 * @param {unknown} value
 * @param {number} min
 * @param {number} max
 * @param {number} fallback
 * @returns {number}
 */
function sanitizeNumber(value, min, max, fallback) {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, num));
}

/**
 * Parse a stored warp point JSON string safely.
 * @param {unknown} raw
 * @returns {{ x: number, y: number, z: number, rx: number, ry: number } | null}
 */
function parsePoint(raw) {
    if (typeof raw !== "string" || raw.length === 0) return null;
    try {
        const parsed = JSON.parse(raw);
        if (
            typeof parsed === "object" &&
            parsed !== null &&
            Number.isFinite(parsed.x) &&
            Number.isFinite(parsed.y) &&
            Number.isFinite(parsed.z)
        ) {
            return {
                x: parsed.x,
                y: parsed.y,
                z: parsed.z,
                rx: Number.isFinite(parsed.rx) ? parsed.rx : 0,
                ry: Number.isFinite(parsed.ry) ? parsed.ry : 0
            };
        }
    } catch {
        // Ignore corrupted data and treat as unset
    }
    return null;
}

/**
 * Capture a player's current location and facing rotation.
 * @param {import("@minecraft/server").Player} player
 * @returns {{ x: number, y: number, z: number, rx: number, ry: number }}
 */
export function createPointFromPlayer(player) {
    const loc = player.location;
    const rot = player.getRotation();
    return {
        x: round2(loc.x),
        y: round2(loc.y),
        z: round2(loc.z),
        rx: round2(rot.x),
        ry: round2(rot.y)
    };
}

/**
 * Read global addon settings from world dynamic properties.
 * @returns {{ hubRadius: number, homeRadius: number, setHomeCooldownMinutes: number, teleportCooldownSeconds: number, opBypass: boolean }}
 */
export function getSettings() {
    const raw = world.getDynamicProperty(PROP_KEYS.SETTINGS);
    if (typeof raw !== "string" || raw.length === 0) {
        return { ...DEFAULT_SETTINGS };
    }
    try {
        const parsed = JSON.parse(raw);
        return {
            hubRadius: sanitizeNumber(
                parsed.hubRadius,
                LIMITS.MIN_RADIUS,
                LIMITS.MAX_RADIUS,
                DEFAULT_SETTINGS.hubRadius
            ),
            homeRadius: sanitizeNumber(
                parsed.homeRadius,
                LIMITS.MIN_RADIUS,
                LIMITS.MAX_RADIUS,
                DEFAULT_SETTINGS.homeRadius
            ),
            setHomeCooldownMinutes: sanitizeNumber(
                parsed.setHomeCooldownMinutes,
                LIMITS.MIN_SETHOME_COOLDOWN_MINUTES,
                LIMITS.MAX_SETHOME_COOLDOWN_MINUTES,
                DEFAULT_SETTINGS.setHomeCooldownMinutes
            ),
            teleportCooldownSeconds: sanitizeNumber(
                parsed.teleportCooldownSeconds,
                LIMITS.MIN_TELEPORT_COOLDOWN_SECONDS,
                LIMITS.MAX_TELEPORT_COOLDOWN_SECONDS,
                DEFAULT_SETTINGS.teleportCooldownSeconds
            ),
            opBypass: typeof parsed.opBypass === "boolean" ? parsed.opBypass : DEFAULT_SETTINGS.opBypass
        };
    } catch {
        return { ...DEFAULT_SETTINGS };
    }
}

/**
 * Save global addon settings to world dynamic properties.
 * @param {{ hubRadius: number, homeRadius: number, setHomeCooldownMinutes: number, teleportCooldownSeconds: number, opBypass: boolean }} settings
 */
export function saveSettings(settings) {
    const clean = {
        hubRadius: round2(
            sanitizeNumber(settings.hubRadius, LIMITS.MIN_RADIUS, LIMITS.MAX_RADIUS, DEFAULT_SETTINGS.hubRadius)
        ),
        homeRadius: round2(
            sanitizeNumber(settings.homeRadius, LIMITS.MIN_RADIUS, LIMITS.MAX_RADIUS, DEFAULT_SETTINGS.homeRadius)
        ),
        setHomeCooldownMinutes: round2(
            sanitizeNumber(
                settings.setHomeCooldownMinutes,
                LIMITS.MIN_SETHOME_COOLDOWN_MINUTES,
                LIMITS.MAX_SETHOME_COOLDOWN_MINUTES,
                DEFAULT_SETTINGS.setHomeCooldownMinutes
            )
        ),
        teleportCooldownSeconds: round2(
            sanitizeNumber(
                settings.teleportCooldownSeconds,
                LIMITS.MIN_TELEPORT_COOLDOWN_SECONDS,
                LIMITS.MAX_TELEPORT_COOLDOWN_SECONDS,
                DEFAULT_SETTINGS.teleportCooldownSeconds
            )
        ),
        opBypass: Boolean(settings.opBypass)
    };
    world.setDynamicProperty(PROP_KEYS.SETTINGS, JSON.stringify(clean));
    return clean;
}

/**
 * Read the server HUB location.
 * @returns {{ x: number, y: number, z: number, rx: number, ry: number } | null}
 */
export function getHub() {
    return parsePoint(world.getDynamicProperty(PROP_KEYS.HUB));
}

/**
 * Save the server HUB location.
 * @param {{ x: number, y: number, z: number, rx: number, ry: number }} point
 */
export function setHub(point) {
    world.setDynamicProperty(PROP_KEYS.HUB, JSON.stringify(point));
}

/**
 * Read a player's personal HOME location.
 * @param {import("@minecraft/server").Player} player
 * @returns {{ x: number, y: number, z: number, rx: number, ry: number } | null}
 */
export function getHome(player) {
    return parsePoint(player.getDynamicProperty(PROP_KEYS.HOME));
}

/**
 * Save a player's personal HOME location.
 * @param {import("@minecraft/server").Player} player
 * @param {{ x: number, y: number, z: number, rx: number, ry: number }} point
 */
export function setHome(player, point) {
    player.setDynamicProperty(PROP_KEYS.HOME, JSON.stringify(point));
}

/**
 * Get the last timestamp (ms) when the player set or moved their home.
 * @param {import("@minecraft/server").Player} player
 * @returns {number}
 */
export function getLastSetHome(player) {
    const val = player.getDynamicProperty(PROP_KEYS.LAST_SET_HOME);
    return typeof val === "number" && Number.isFinite(val) ? val : 0;
}

/**
 * Save the timestamp (ms) when the player set or moved their home.
 * @param {import("@minecraft/server").Player} player
 * @param {number} timestampMs
 */
export function setLastSetHome(player, timestampMs) {
    player.setDynamicProperty(PROP_KEYS.LAST_SET_HOME, timestampMs);
}

/**
 * Get the last timestamp (ms) when the player teleported.
 * @param {import("@minecraft/server").Player} player
 * @returns {number}
 */
export function getLastTeleport(player) {
    const val = player.getDynamicProperty(PROP_KEYS.LAST_TELEPORT);
    return typeof val === "number" && Number.isFinite(val) ? val : 0;
}

/**
 * Save the timestamp (ms) when the player teleported.
 * @param {import("@minecraft/server").Player} player
 * @param {number} timestampMs
 */
export function setLastTeleport(player, timestampMs) {
    player.setDynamicProperty(PROP_KEYS.LAST_TELEPORT, timestampMs);
}
