import { Avatar } from '@vkontakte/vkui';
import { useProfile } from '../context/ProfileContext';
import { apiPost } from '../api/client';
import { notify } from '../utils/notifications';
import { useState } from 'react';

export function PlayerProfileModal() {
  const { selectedPlayer, closeProfile } = useProfile();
  const [buying, setBuying] = useState(false);
  const PLAYER_PURCHASE_PRICE = 100;

  if (!selectedPlayer) return null;

  const handleAttack = async () => {
    try {
      const data = await apiPost<{ stolenSlave: { name: string } }>('/attack', { defenderId: selectedPlayer.vk_id });
      notify('⚔️ Успех', `Украл ${data.stolenSlave.name}!`, 'success');
      closeProfile();
    } catch (e: any) {
      notify('❌ Ошибка', e.message || 'Не удалось', 'error');
    }
  };

  const handleBuyPlayer = async () => {
    if (buying) return;
    setBuying(true);
    try {
      const data = await apiPost<{ paid: number }>('/character/buy-player', { targetVkId: selectedPlayer.vk_id });
      notify('Куплен', `За ${data.paid.toLocaleString()} 💰`, 'success');
      closeProfile();
    } catch (e: any) {
      notify('Ошибка', e.message || 'Не удалось купить', 'error');
    } finally {
      setBuying(false);
    }
  };

  return (
    <div className="player-profile-overlay" role="dialog" aria-modal="true" aria-label="Профиль игрока">
      <section className="player-profile-modal">
        <header className="player-profile-header"><span>Профиль игрока</span><button type="button" className="player-profile-close" onClick={closeProfile} aria-label="Закрыть">×</button></header>
        <div className="player-profile-status"><span>🏆 3 место</span><span>● В игре</span></div>
        <div className="player-profile-identity"><div className="player-profile-avatar"><Avatar size={76} src={selectedPlayer.avatar} /></div><div className="player-profile-level">⚡ 4</div><h2>{selectedPlayer.name}</h2></div>
        <div className="player-profile-stats"><div><strong>{selectedPlayer.coins.toLocaleString('ru-RU')} 🟡</strong><span>Баланс</span></div><div><strong>+{selectedPlayer.income || 0}/ч</strong><span>Стажёр</span></div><div><strong>{selectedPlayer.slaves?.length || 0}</strong><span>Работники</span></div></div>
        <div className="player-profile-actions"><span className="player-profile-clan">🏰 {selectedPlayer.clanName || 'Без клана'}</span><button type="button" onClick={handleAttack}>Сейчас бросить камень нельзя</button></div>
        <div className="player-profile-workers-heading"><strong>Работники&nbsp; {selectedPlayer.slaves?.length || 0}</strong><span>База после покупки</span></div>
        <div className="player-profile-workers">{selectedPlayer.slaves?.slice(0, 10).map((ch: any) => <div className="player-worker-row" key={ch.id}><Avatar size={40} src={ch.avatar} /><div><strong>{ch.name}</strong><span>+{ch.income || 0}/ч <em>{ch.rarity || 'Дворник'}</em></span></div><span className="player-worker-price">♧ 200 🟡</span></div>)}{(!selectedPlayer.slaves || selectedPlayer.slaves.length === 0) && <div className="player-profile-empty">Работников пока нет</div>}</div>
        <div className="player-profile-footer"><button type="button" className="player-profile-buy" onClick={handleBuyPlayer} disabled={buying}>♧ {buying ? 'Покупка...' : `Купить за ${PLAYER_PURCHASE_PRICE} 🟡`}</button><span>Игрок станет вашим работником</span></div>
      </section>
    </div>
  );
}