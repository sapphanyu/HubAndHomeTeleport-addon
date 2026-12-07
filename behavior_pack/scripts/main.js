/**
 * HubAndHomeTeleport - Minecraft Bedrock Addon
 * Author: สัพพัญญู คำตุ้ม
 * Repository: https://github.com/sapphanyu/HubAndHomeTeleport-addon
 * Copyright (c) 2026 สัพพัญญู คำตุ้ม. All Rights Reserved.
 */

import {
    CommandPermissionLevel,
    CustomCommandStatus,
    Player,
    system,
    world
} from "@minecraft/server";
import {
    handleSetHome,
    handleSetHub,
    handleWarpToHome,
    handleWarpToHub
} from "./teleport.js";
import { openAdminSettingsMenu, openMainMenu } from "./ui.js";
import { startZoneMonitor } from "./zoneMonitor.js";

/**
 * Helper to execute a player-only command safely inside system.run.
 * @param {import("@minecraft/server").CustomCommandOrigin} origin
 * @param {(player: Player) => void | Promise<void>} action
 */
function runPlayerCommand(origin, action) {
    const entity = origin.sourceEntity;
    if (!entity || !(entity instanceof Player)) {
        return {
            status: CustomCommandStatus.Failure,
            message: "คำสั่งนี้สามารถใช้งานได้เฉพาะผู้เล่นในเกมเท่านั้น"
        };
    }

    system.run(() => {
        if (!entity.isValid) return;
        Promise.resolve(action(entity)).catch((err) => {
            console.error(`[HubAndHomeTeleport] Command error: ${err}`);
        });
    });

    return {
        status: CustomCommandStatus.Success
    };
}

system.beforeEvents.startup.subscribe((event) => {
    const { customCommandRegistry } = event;

    customCommandRegistry.registerCommand(
        {
            name: "warp:hub",
            description: "วาปไปยังจุด HUB ของเซิร์ฟเวอร์ (ต้องอยู่ในรัศมี HOME)",
            permissionLevel: CommandPermissionLevel.Any,
            cheatsRequired: false
        },
        (origin) => runPlayerCommand(origin, handleWarpToHub)
    );

    customCommandRegistry.registerCommand(
        {
            name: "warp:home",
            description: "วาปกลับไปยังจุด HOME ของตัวเอง (ต้องอยู่ในรัศมี HUB)",
            permissionLevel: CommandPermissionLevel.Any,
            cheatsRequired: false
        },
        (origin) => runPlayerCommand(origin, handleWarpToHome)
    );

    customCommandRegistry.registerCommand(
        {
            name: "warp:sethome",
            description: "ตั้งหรือย้ายจุด HOME ณ ตำแหน่งที่ยืนอยู่ (เฉพาะ Overworld)",
            permissionLevel: CommandPermissionLevel.Any,
            cheatsRequired: false
        },
        (origin) => runPlayerCommand(origin, handleSetHome)
    );

    customCommandRegistry.registerCommand(
        {
            name: "warp:sethub",
            description: "[OP] ตั้งจุด HUB ของเซิร์ฟเวอร์ ณ ตำแหน่งที่ยืนอยู่ (เฉพาะ Overworld)",
            permissionLevel: CommandPermissionLevel.GameDirectors,
            cheatsRequired: false
        },
        (origin) => runPlayerCommand(origin, handleSetHub)
    );

    customCommandRegistry.registerCommand(
        {
            name: "warp:menu",
            description: "เปิดหน้าต่างเมนูวาป HUB & HOME",
            permissionLevel: CommandPermissionLevel.Any,
            cheatsRequired: false
        },
        (origin) => runPlayerCommand(origin, openMainMenu)
    );

    customCommandRegistry.registerCommand(
        {
            name: "warp:admin",
            description: "[OP] เปิดหน้าต่างตั้งค่ารัศมี คูลดาวน์ และสิทธิ์ OP Bypass",
            permissionLevel: CommandPermissionLevel.GameDirectors,
            cheatsRequired: false
        },
        (origin) => runPlayerCommand(origin, openAdminSettingsMenu)
    );
});

world.afterEvents.worldLoad.subscribe(() => {
    startZoneMonitor();
});
