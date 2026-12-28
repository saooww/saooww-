import assert from "node:assert/strict";
import { matchesSetting, profileSum } from "../src/features/more/profileTools";

assert.ok(matchesSetting("СЧЕТ УМОЛЧ", "Счёт по умолчанию"));
assert.ok(matchesSetting("защита pin", "Приватность и защита", "PIN"));
assert.ok(matchesSetting("  FACE-id ", "Безопасность", "Face ID"));
assert.ok(matchesSetting("moneda", "Moneda principal"));
assert.ok(matchesSetting("汇率", "货币汇率"));
assert.ok(!matchesSetting("доступ карта", "Доступ", "Код-пароль"));
assert.equal(profileSum([]),0);
assert.equal(profileSum([37,5,0,55]),97);
assert.equal(profileSum([1000,null]),null);
assert.equal(profileSum([.1]),null);
assert.equal(profileSum([Number.MAX_SAFE_INTEGER,1]),null);
console.log("Profile search and FX totals passed");
