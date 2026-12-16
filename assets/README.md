# 커스텀 이미지(에셋) 교체 가이드

Worlds Savior는 기본적으로 코드로 생성되는 픽셀아트 스프라이트를 사용하지만,
원하는 PNG / WebP 이미지를 이 폴더에 넣고 `custom-assets.json`에 등록하면 **즉시 내 이미지로 교체**됩니다!

## 방법
1. 이 폴더(`assets/`) 아래에 이미지 파일을 넣습니다. (예: `assets/sprites/player.png`)
2. `assets/custom-assets.json`의 `sprites` 항목에 키와 경로를 추가합니다:
```json
{
  "sprites": {
    "player": "./assets/sprites/player.png",
    "goblin_scout": "./assets/sprites/goblin.png",
    "goblin_king": "./assets/sprites/goblin_king.png",
    "ancient_golem": "./assets/sprites/golem.png"
  }
}
```
3. 오프라인 캐시에도 포함하려면 `sw.js`의 `CORE_ASSETS` 배열에 해당 이미지 경로를 추가하고 `CACHE_NAME` 버전을 올려주세요.

## 사용 가능한 주요 스프라이트 키
- 플레이어: `player`
- NPC/오브젝트: `npc_merchant`, `npc_smith`, `campfire`, `chest_closed`, `chest_open`, `chest_rare`, `portal`
- 스테이지 1 몬스터: `goblin_scout`, `goblin_spear`, `goblin_archer`, `goblin_shaman`, `goblin_assassin`, `hobgoblin_chief`, `goblin_king`
- 스테이지 2 몬스터: `kobold_miner`, `kobold_bomber`, `cave_slime`, `cave_stalker`, `crystal_slime`, `ancient_golem`
