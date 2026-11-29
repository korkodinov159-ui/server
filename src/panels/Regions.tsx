import type React from 'react';
import { Panel, PanelHeader, Div } from '@vkontakte/vkui';
import { useState, useEffect } from 'react';
import { apiGet } from '../api/client';
import { useGame } from '../store/gameStore';

const WORLD_POSITIONS: React.CSSProperties[] = [
  { left: '8%', top: '8%' }, { left: '54%', top: '7%' }, { left: '28%', top: '20%' }, { left: '70%', top: '22%' },
  { left: '5%', top: '36%' }, { left: '42%', top: '35%' }, { left: '76%', top: '40%' }, { left: '20%', top: '52%' },
  { left: '55%', top: '53%' }, { left: '8%', top: '70%' }, { left: '42%', top: '72%' }, { left: '72%', top: '72%' },
];
const BUILDINGS = [['production_level', 'Производство'], ['storage_level', 'Склад'], ['fortress_level', 'Крепость']] as const;

export function Regions() {
  const { regions, resources, dailyTask, claimRegionDailyTask, buyRegion, upgradeRegion, collectRegions } = useGame();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [ranking, setRanking] = useState<Array<{ vkId: string; regionCount: number; totalRate: number }>>([]);
  const selected = regions.find((region) => region.id === selectedId);

  useEffect(() => { void apiGet<Array<{ vkId: string; regionCount: number; totalRate: number }>>('/world-regions/ranking').then(setRanking).catch(() => {}); }, [regions]);
  return (
    <Panel id="regions" className="custom-app-bg">
      <PanelHeader style={{ background: 'transparent' }}>Мировая карта</PanelHeader>
      <Div className="page-shell page-content regions-page">
        <div className="glass-panel"><strong>🏆 Рейтинг владельцев</strong>{ranking.length === 0 ? <p className="text-sub">Пока никто не захватил регион</p> : ranking.slice(0, 3).map((item, index) => <p key={item.vkId}>#{index + 1} · {item.vkId} — {item.regionCount} региона · {item.totalRate}/ч</p>)}</div>

        <div className="glass-panel region-resources" aria-label="Ресурсы"><b>💰 {resources.coins.toLocaleString('ru-RU')}</b><b>⛏️ {resources.ore}</b><b>🪵 {resources.wood}</b><b>🍞 {resources.food}</b></div>
        {dailyTask && <div className="glass-panel region-daily-task"><strong>🎯 Задание дня</strong><p>Соберите ресурсы: {dailyTask.progress}/{dailyTask.target}</p><p className="text-sub">{dailyTask.bonusText}</p><button className="btn-primary" onClick={() => void claimRegionDailyTask()} disabled={dailyTask.progress < dailyTask.target || dailyTask.claimed}>{dailyTask.claimed ? 'Награда получена' : `Забрать · ${dailyTask.reward.toLocaleString('ru-RU')} 💰`}</button></div>}
        <button className="btn-primary" onClick={() => void collectRegions()}>Собрать ресурсы</button>
        <div className="regions-map" role="group" aria-label="Общая карта регионов"><div className="regions-map-hint">12 регионов · свободные можно захватить</div>{regions.map((region, index) => <button key={region.id} type="button" className={`region-zone ${region.isMine ? 'region-zone-owned' : ''}`} style={WORLD_POSITIONS[index] || {}} onClick={() => setSelectedId(String(region.id))} aria-label={`${region.name}. ${region.owner_vk_id ? 'Занят' : 'Свободен'}`}><span className="region-zone-label">{region.emoji} {region.name}</span><span className="region-zone-level">{region.owner_vk_id ? `Ур. ${region.level}` : `Свободен · ${region.cost.toLocaleString('ru-RU')} 💰`}</span></button>)}</div>
        {selected && <div className="region-dialog-backdrop" role="presentation" onClick={() => setSelectedId(null)}><section className="region-dialog glass-panel" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}><button type="button" className="region-dialog-close" onClick={() => setSelectedId(null)} aria-label="Закрыть">×</button><div className="region-dialog-icon">{selected.emoji}</div><h2>{selected.name}</h2><p className="text-sub">{selected.isBonus ? '🔥 Бонус дня: доход ×2' : 'Общий регион мира'}</p><div className="region-stats"><span>Доход<strong>{selected.rate}/ч</strong></span><span>Защита<strong>{selected.defense}</strong></span><span>Владелец<strong>{selected.owner_vk_id ? (selected.isMine ? 'Вы' : 'Игрок') : 'Свободен'}</strong></span><span>Уровень<strong>{selected.level}</strong></span></div>{!selected.owner_vk_id ? <button className="btn-primary" onClick={() => void buyRegion(String(selected.id))}>Захватить за {selected.cost.toLocaleString('ru-RU')} 💰</button> : selected.isMine ? <div>{BUILDINGS.map(([building, label]) => <button key={building} className="btn-primary" onClick={() => void upgradeRegion(String(selected.id), building)} style={{ marginTop: 8 }}>{label} · ур. {selected[building] || 1}</button>)}</div> : <p>Регион занят другим игроком.</p>}</section></div>}
      </Div>
    </Panel>
  );
}

