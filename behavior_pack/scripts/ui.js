/**
 * HubAndHomeTeleport - Minecraft Bedrock Addon
 * Author: สัพพัญญู คำตุ้ม
 * Repository: https://github.com/sapphanyu/HubAndHomeTeleport-addon
 * Copyright (c) 2026 สัพพัญญู คำตุ้ม. All Rights Reserved.
 */

import { system } from "@minecraft/server";
import { ActionFormData, FormCancelationReason, ModalFormData } from "@minecraft/server-ui";
import {
    LIMITS,
    PREFIX,
    formatCoords,
    formatDistance,
    formatDuration
} from "./config.js";
import { getHome, getHub, getSettings, saveSettings } from "./storage.js";
import {
    calculateDistance3D,
    getRemainingSetHomeCooldownMs,
    getRemainingTeleportCooldownMs,
    handleSetHome,
    handleSetHub,
    handleWarpToHome,
    handleWarpToHub,
    isInOverworld,
    isOperator,
    shouldBypass
} from "./teleport.js";

/**
 * Wait for a specified number of game ticks.
 * @param {number} ticks
 * @returns {Promise<void>}
 */
function waitTicks(ticks) {
    return new Promise((resolve) => {
        system.runTimeout(resolve, ticks);
    });
}

/**
 * Show a UI form and automatically retry if the player's chat screen is still closing (UserBusy).
 * @template {ActionFormData | ModalFormData} T
 * @param {T} form
 * @param {import("@minecraft/server").Player} player
 * @param {number} [maxRetries]
 */
async function showFormWithRetry(form, player, maxRetries = 15) {
    for (let attempt = 0; attempt < maxRetries; attempt++) {
        if (!player.isValid) return null;
        const response = await form.show(player);
        if (!response.canceled || response.cancelationReason !== FormCancelationReason.UserBusy) {
            return response;
        }
        await waitTicks(2);
    }
    return null;
}

/**
 * Open the main warp menu UI (/warp:menu).
 * @param {import("@minecraft/server").Player} player
 */
export async function openMainMenu(player) {
    const settings = getSettings();
    const hub = getHub();
    const home = getHome(player);
    const op = isOperator(player);
    const bypass = shouldBypass(player, settings);
    const inOverworld = isInOverworld(player);
    const tpCooldownMs = getRemainingTeleportCooldownMs(player, settings);
    const setHomeCooldownMs = getRemainingSetHomeCooldownMs(player, settings);

    const distToHub = hub && inOverworld ? calculateDistance3D(player.location, hub) : null;
    const distToHome = home && inOverworld ? calculateDistance3D(player.location, home) : null;

    const lines = [];
    lines.push("§l§bจุด HUB ของเซิร์ฟเวอร์:");
    if (hub) {
        const distInfo = distToHub !== null ? ` §7(ห่าง ${formatDistance(distToHub)} บล็อค)` : " §c(อยู่นอก Overworld)";
        lines.push(`§f  พิกัด: §a${formatCoords(hub)}${distInfo}`);
        lines.push(`§f  รัศมีวาปจาก HUB: §e${settings.hubRadius} บล็อค`);
    } else {
        lines.push("§c  ยังไม่ได้ตั้งค่า (ต้องให้ OP ตั้งด้วย /warp:sethub)");
    }

    lines.push("");
    lines.push("§l§eจุด HOME ของคุณ:");
    if (home) {
        const distInfo = distToHome !== null ? ` §7(ห่าง ${formatDistance(distToHome)} บล็อค)` : " §c(อยู่นอก Overworld)";
        lines.push(`§f  พิกัด: §a${formatCoords(home)}${distInfo}`);
        lines.push(`§f  รัศมีวาปจาก HOME: §e${settings.homeRadius} บล็อค`);
    } else {
        lines.push("§7  ยังไม่ได้ตั้งค่า (กดปุ่มด้านล่างหรือพิมพ์ /warp:sethome)");
    }

    if (tpCooldownMs > 0 && !bypass) {
        lines.push("");
        lines.push(`§cคูลดาวน์การวาป: เหลืออีก ${formatDuration(tpCooldownMs)}`);
    }
    if (setHomeCooldownMs > 0 && !bypass) {
        lines.push(`§eคูลดาวน์ย้ายบ้าน: เหลืออีก ${formatDuration(setHomeCooldownMs)}`);
    }
    if (op) {
        lines.push("");
        lines.push(`§dโหมด OP Bypass: ${settings.opBypass ? "§aเปิดอยู่" : "§cปิดอยู่"}`);
    }

    // Build dynamic button sub-labels
    let hubBtnSub = "§aพร้อมวาป";
    if (!hub) {
        hubBtnSub = "§cยังไม่ตั้งจุด HUB";
    } else if (!bypass) {
        if (!inOverworld) hubBtnSub = "§cต้องอยู่ใน Overworld";
        else if (!home) hubBtnSub = "§cต้องตั้ง HOME ก่อน";
        else if (distToHome > settings.homeRadius) {
            hubBtnSub = `§cอยู่นอกรัศมี HOME (${formatDistance(distToHome)}/${settings.homeRadius} บล็อค)`;
        } else if (tpCooldownMs > 0) {
            hubBtnSub = `§cรอคูลดาวน์ ${formatDuration(tpCooldownMs)}`;
        }
    } else {
        hubBtnSub = "§dพร้อมวาป (OP Bypass)";
    }

    let homeBtnSub = "§aพร้อมวาป";
    if (!home) {
        homeBtnSub = "§cยังไม่ตั้งจุด HOME";
    } else if (!bypass) {
        if (!hub) homeBtnSub = "§cยังไม่ตั้งจุด HUB";
        else if (!inOverworld) homeBtnSub = "§cต้องอยู่ใน Overworld";
        else if (distToHub > settings.hubRadius) {
            homeBtnSub = `§cอยู่นอกรัศมี HUB (${formatDistance(distToHub)}/${settings.hubRadius} บล็อค)`;
        } else if (tpCooldownMs > 0) {
            homeBtnSub = `§cรอคูลดาวน์ ${formatDuration(tpCooldownMs)}`;
        }
    } else {
        homeBtnSub = "§dพร้อมวาป (OP Bypass)";
    }

    let setHomeBtnSub = home ? "§7ย้ายตำแหน่งบ้านมาจุดที่ยืนอยู่" : "§aตั้งบ้านครั้งแรกที่นี่";
    if (!inOverworld) {
        setHomeBtnSub = "§cตั้งได้เฉพาะใน Overworld";
    } else if (home && setHomeCooldownMs > 0 && !bypass) {
        setHomeBtnSub = `§cรออีก ${formatDuration(setHomeCooldownMs)}`;
    }

    const form = new ActionFormData()
        .title("§l§6ระบบวาป HUB & HOME")
        .body(lines.join("\n"))
        .button(`§l§bวาปไป HUB\n§r${hubBtnSub}`, "textures/items/compass_item")
        .button(`§l§aวาปไป HOME\n§r${homeBtnSub}`, "textures/items/bed_red")
        .button(`§l§eตั้ง / ย้ายจุด HOME ที่นี่\n§r${setHomeBtnSub}`, "textures/items/ender_pearl");

    if (op) {
        form.button("§l§6[OP] ตั้งจุด HUB ที่นี่\n§r§7กำหนดพิกัด HUB กลางของเซิร์ฟเวอร์", "textures/items/nether_star");
        form.button("§l§d[OP] ตั้งค่าระบบวาป\n§r§7ปรับรัศมี คูลดาวน์ และ OP Bypass", "textures/items/redstone_dust");
    }

    const response = await showFormWithRetry(form, player);
    if (!response || response.canceled) return;

    switch (response.selection) {
        case 0:
            handleWarpToHub(player);
            break;
        case 1:
            handleWarpToHome(player);
            break;
        case 2:
            handleSetHome(player);
            break;
        case 3:
            if (op) handleSetHub(player);
            break;
        case 4:
            if (op) await openAdminSettingsMenu(player);
            break;
    }
}

/**
 * Open the OP admin settings modal (/warp:admin).
 * @param {import("@minecraft/server").Player} player
 */
export async function openAdminSettingsMenu(player) {
    if (!isOperator(player)) {
        player.sendMessage(`${PREFIX}§cเฉพาะแอดมิน (OP) เท่านั้นที่สามารถเปิดหน้าตั้งค่าได้`);
        return;
    }

    const settings = getSettings();

    const form = new ModalFormData()
        .title("§l§dตั้งค่าระบบ Hub & Home (OP)")
        .textField(
            `รัศมีรอบจุด HUB (บล็อค) [${LIMITS.MIN_RADIUS} - ${LIMITS.MAX_RADIUS}]`,
            String(settings.hubRadius),
            { defaultValue: String(settings.hubRadius) }
        )
        .textField(
            `รัศมีรอบจุด HOME (บล็อค) [${LIMITS.MIN_RADIUS} - ${LIMITS.MAX_RADIUS}]`,
            String(settings.homeRadius),
            { defaultValue: String(settings.homeRadius) }
        )
        .textField(
            `คูลดาวน์ย้ายบ้าน /sethome (นาที, 0 = ปิด) [${LIMITS.MIN_SETHOME_COOLDOWN_MINUTES} - ${LIMITS.MAX_SETHOME_COOLDOWN_MINUTES}]`,
            String(settings.setHomeCooldownMinutes),
            { defaultValue: String(settings.setHomeCooldownMinutes) }
        )
        .textField(
            `คูลดาวน์การวาป (วินาที, 0 = ปิด) [${LIMITS.MIN_TELEPORT_COOLDOWN_SECONDS} - ${LIMITS.MAX_TELEPORT_COOLDOWN_SECONDS}]`,
            String(settings.teleportCooldownSeconds),
            { defaultValue: String(settings.teleportCooldownSeconds) }
        )
        .toggle("ให้ OP ข้ามเงื่อนไขรัศมีและคูลดาวน์ (OP Bypass)", {
            defaultValue: settings.opBypass
        });

    const response = await showFormWithRetry(form, player);
    if (!response || response.canceled || !response.formValues) return;

    const [rawHubRadius, rawHomeRadius, rawSetHomeCd, rawTpCd, rawOpBypass] = response.formValues;

    const hubRadius = Number(String(rawHubRadius).trim());
    const homeRadius = Number(String(rawHomeRadius).trim());
    const setHomeCooldownMinutes = Number(String(rawSetHomeCd).trim());
    const teleportCooldownSeconds = Number(String(rawTpCd).trim());
    const opBypass = Boolean(rawOpBypass);

    if (!Number.isFinite(hubRadius) || hubRadius < LIMITS.MIN_RADIUS || hubRadius > LIMITS.MAX_RADIUS) {
        player.sendMessage(
            `${PREFIX}§cค่ารัศมี HUB ไม่ถูกต้อง กรุณากรอกตัวเลขระหว่าง ${LIMITS.MIN_RADIUS} ถึง ${LIMITS.MAX_RADIUS}`
        );
        return;
    }
    if (!Number.isFinite(homeRadius) || homeRadius < LIMITS.MIN_RADIUS || homeRadius > LIMITS.MAX_RADIUS) {
        player.sendMessage(
            `${PREFIX}§cค่ารัศมี HOME ไม่ถูกต้อง กรุณากรอกตัวเลขระหว่าง ${LIMITS.MIN_RADIUS} ถึง ${LIMITS.MAX_RADIUS}`
        );
        return;
    }
    if (
        !Number.isFinite(setHomeCooldownMinutes) ||
        setHomeCooldownMinutes < LIMITS.MIN_SETHOME_COOLDOWN_MINUTES ||
        setHomeCooldownMinutes > LIMITS.MAX_SETHOME_COOLDOWN_MINUTES
    ) {
        player.sendMessage(
            `${PREFIX}§cค่าคูลดาวน์ย้ายบ้านไม่ถูกต้อง กรุณากรอกตัวเลขระหว่าง ${LIMITS.MIN_SETHOME_COOLDOWN_MINUTES} ถึง ${LIMITS.MAX_SETHOME_COOLDOWN_MINUTES}`
        );
        return;
    }
    if (
        !Number.isFinite(teleportCooldownSeconds) ||
        teleportCooldownSeconds < LIMITS.MIN_TELEPORT_COOLDOWN_SECONDS ||
        teleportCooldownSeconds > LIMITS.MAX_TELEPORT_COOLDOWN_SECONDS
    ) {
        player.sendMessage(
            `${PREFIX}§cค่าคูลดาวน์การวาปไม่ถูกต้อง กรุณากรอกตัวเลขระหว่าง ${LIMITS.MIN_TELEPORT_COOLDOWN_SECONDS} ถึง ${LIMITS.MAX_TELEPORT_COOLDOWN_SECONDS}`
        );
        return;
    }

    const updated = saveSettings({
        hubRadius,
        homeRadius,
        setHomeCooldownMinutes,
        teleportCooldownSeconds,
        opBypass
    });

    player.sendMessage(
        `${PREFIX}§aบันทึกการตั้งค่าเรียบร้อยแล้ว:\n` +
            `§7- รัศมี HUB: §e${updated.hubRadius} บล็อค §7| รัศมี HOME: §e${updated.homeRadius} บล็อค\n` +
            `§7- คูลดาวน์ย้ายบ้าน: §e${updated.setHomeCooldownMinutes} นาที §7| คูลดาวน์วาป: §e${updated.teleportCooldownSeconds} วินาที\n` +
            `§7- OP Bypass: ${updated.opBypass ? "§aเปิด" : "§cปิด"}`
    );
}
