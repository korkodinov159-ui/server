import { useState } from 'react';
import { Panel, PanelHeader, Div } from '@vkontakte/vkui';
import { useGame } from '../store/gameStore';

export function Shop() {
  const { player, buyLimitCoins } = useGame();
  const [tab, setTab] = useState<'boosts' | 'frames' | 'coins'>('boosts');

  return (
    <Panel id="shop" className="custom-app-bg">
      <PanelHeader style={{ background: 'transparent' }}>Магазин</PanelHeader>
      
      <Div className="page-shell shop-page" style={{ padding: '0 16px', paddingBottom: 100 }}>
        
        <header className="shop-hero">
          <div className="shop-eyebrow">ПЕРСОНАЛИЗАЦИЯ · БОНУСЫ · ПАКЕТЫ</div>
          <h1>Магазин</h1>
          <p>Усиль свой профиль и выделись среди других игроков</p>
          <div className="shop-wallet">
            <div><span>Монеты</span><strong>{player.coins.toLocaleString('ru-RU')}</strong></div>
          </div>
        </header>

        <div className="shop-promo"><span>Оплата голосами отключена</span><b>СБП будет подключена официально</b></div>

        <div className="shop-tabs" role="tablist" aria-label="Разделы магазина">
          <button type="button" role="tab" aria-selected={tab === 'boosts'} className={tab === 'boosts' ? 'shop-tab shop-tab-active' : 'shop-tab'} onClick={() => setTab('boosts')}>Бусты</button>
          <button type="button" role="tab" aria-selected={tab === 'frames'} className={tab === 'frames' ? 'shop-tab shop-tab-active' : 'shop-tab'} onClick={() => setTab('frames')}>Украшения</button>
          <button type="button" role="tab" aria-selected={tab === 'coins'} className={tab === 'coins' ? 'shop-tab shop-tab-active' : 'shop-tab'} onClick={() => setTab('coins')}>Монеты</button>
        </div>

        {tab === 'boosts' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="glass-panel" style={{ flexDirection: 'column', alignItems: 'stretch', padding: 16 }}>
              <div className="text-value" style={{ marginBottom: 8 }}>👥 Расширение мест (+5000)</div>
              <button className="btn-primary" style={{ marginTop: 0, padding: 10, fontSize: 13 }} onClick={buyLimitCoins}>
                {(50000 * Math.pow(3, player.limitLevel)).toLocaleString()} 💰
              </button>
            </div>
            <div className="glass-panel"><div><div className="text-value">Платные бусты временно недоступны</div><div className="text-sub">Оплата голосами удалена. Новая система появится после подключения официального эквайринга.</div></div></div>
          </div>
        )}

        {tab === 'frames' && <div className="glass-panel"><div><div className="text-value">Украшения временно недоступны</div><div className="text-sub">Оплата через VK больше не используется.</div></div></div>}

        {tab === 'coins' && (
          <div className="glass-panel" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
            <div className="text-value">Пополнение через СБП</div>
            <div className="text-sub" style={{ marginTop: 8 }}>Официальная оплата через СБП ещё не настроена. Для автоматического зачисления нужен merchant-аккаунт платёжного провайдера и webhook.</div>
          </div>
        )}

      </Div>
    </Panel>
  );
}