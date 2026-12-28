import { useLayoutEffect, useRef, useState } from 'react'
import { android, invoke } from './playerPlatform'
import { report } from './model'
import { Check, Music2, Play, X } from 'lucide-react'
import { LiquidGlass } from './LiquidGlass'

export const services = [
  {id:'spotify', name:'Spotify', icon:'/services/spotify.png'}, {id:'yandex', name:'Яндекс Музыка', icon:'/services/yandex.svg'},
  {id:'vk', name:'VK Музыка', icon:'/services/vk.jpg'}, {id:'youtube', name:'YouTube Music', icon:'/services/youtube.png'},
  {id:'apple', name:'Apple Music', icon:'/services/apple.png'},
]
type Service = typeof services[number]
export const openService = (service: Service) => invoke<void>('open_streaming_service', {service:service.id})
export const openAccess = () => invoke('notification_settings').catch(report)

export function MusicAccess() {
  return <section className="idle-player music-access" data-glass-skip="" aria-labelledby="access-title">
    <span className="idle-note" aria-hidden="true"><Music2 strokeWidth={1.7}/></span>
    <h2 id="access-title">Подключите музыку</h2>
    <p>Разрешите VITRA Плееру доступ к уведомлениям в настройках Android. Он нужен для управления музыкой. VITRA не читает содержимое сообщений.</p>
    <LiquidGlass as="trigger" material="clear" tint={0} size="lg" onClick={openAccess}>Открыть настройки</LiquidGlass>
  </section>
}

export function ServicePicker({selected, choose, close}: {
  selected?: Service; choose: (id: string) => void; close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    const current = dialog.querySelector<HTMLButtonElement>('[aria-pressed=true]') ??
      dialog.querySelector<HTMLButtonElement>('.service-option')
    current?.focus()
    return () => dialog.close()
  },[])
  return <LiquidGlass as="dialog" surface="panel" className="service-picker" ref={ref} aria-labelledby="service-title"
    onCancel={e => { e.preventDefault(); close() }} onClick={e => { if (e.target === e.currentTarget) close() }}>
    <div>
      <div className="row">
        <h2 id="service-title">Стриминговый сервис</h2>
        <LiquidGlass as="button" surface="control" aria-label="Закрыть выбор сервиса" onClick={close}><X size={18}/></LiquidGlass>
      </div>
      {services.map(service => <LiquidGlass as="button" surface="option" key={service.id} className="service-option"
        aria-pressed={selected === service} onClick={() => choose(service.id)}>
        {service.name}{selected === service && <Check size={18}/>}
      </LiquidGlass>)}
      <p>{android ? 'Сервис откроется в приложении, если оно установлено, или в браузере.' :
        'Spotify и Яндекс Музыка откроются в приложении, если оно установлено. Остальные сервисы откроются в браузере.'}</p>
    </div>
  </LiquidGlass>
}

export function IdlePlayer({error, service, select}: {error: boolean; service?: Service; select: () => void}) {
  const [failed, setFailed] = useState<string>()
  function launch() {
    if (!service) return select()
    setFailed(undefined)
    return openService(service).catch(() => setFailed(service.id))
  }
  if (android && error) return <MusicAccess/>
  return <section className="idle-player" data-glass-skip="" aria-labelledby="idle-title">
    <span className="idle-note" aria-hidden="true"><Music2 strokeWidth={1.7}/></span>
    <h2 id="idle-title">{error ? 'Нет доступа к музыке' : 'Что послушаем?'}</h2>
    <p>{error ? 'Запустите VITRA от обычного пользователя и снова включите музыку.'
      : <>{service ? 'Выбранный сервис — ' + service.name + '.' : 'Включите музыку в приложении или браузере.'}<br/>Трек появится здесь автоматически.</>}</p>
    <LiquidGlass as="trigger" material="clear" tint={0} size="lg" icon={<Play fill="currentColor"/>} iconPosition="start"
      aria-haspopup={service ? undefined : 'dialog'} onClick={launch}>
      {service ? 'Включить стриминговый сервис' : 'Выберите стриминговый сервис'}
    </LiquidGlass>
    {failed && failed === service?.id && <LiquidGlass as="small" surface="notice" role="alert">Не удалось открыть сервис. Проверьте браузер по умолчанию.</LiquidGlass>}
  </section>
}
