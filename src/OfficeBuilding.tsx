import type { CSSProperties } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { OfficeRoom, RoomId } from './game';
import './office.css';

const floors: { level: string; name: string; rooms: RoomId[] }[] = [
  { level: '03', name: 'Strategy floor', rooms: ['command', 'research', 'pipeline'] },
  { level: '02', name: 'Studio floor', rooms: ['outreach', 'sales', 'workshop'] },
  { level: '01', name: 'Records floor', rooms: ['finance', 'archive'] },
];

function Room({ room, onEnter }: { room: OfficeRoom; onEnter: (id: RoomId) => void }) {
  const descriptionId = `office-description-${room.id}`;
  return (
    <button
      type="button"
      className={`office-room office-room--${room.id} office-room--${room.tone}`}
      style={{ '--room-accent': room.color } as CSSProperties}
      aria-label={`Enter ${room.name}`}
      aria-describedby={descriptionId}
      onClick={() => onEnter(room.id)}
    >
      <span className="office-room-lintel">
        <strong>{room.name}</strong>
        <ArrowUpRight size={15} aria-hidden="true" />
      </span>
      <span className="office-room-scene" aria-hidden="true">
        <img className="office-room-art" src={`/game/room-${room.id}.png`} alt="" width={768} height={448} draggable={false} />
        {room.id === 'archive' && (
          <img className="office-archive-extension" src="/game/room-archive.png" alt="" width={768} height={448} draggable={false} />
        )}
        <img className="office-room-agent" src={`/game/agent-${room.id}.png`} alt="" width={72} height={96} draggable={false} />
        <span className="office-room-threshold" />
      </span>
      <span className="office-room-plaque">
        <span className="office-room-person">
          <strong>{room.agent}</strong>
          <span className="office-room-state"><span className="office-state-light" />{room.state}</span>
        </span>
        <span className="office-room-bottom">
          <span className="office-room-count">{room.count}</span>
          <span className="office-room-action">Enter<span className="office-room-enter-hint"> workspace</span></span>
        </span>
      </span>
      <span className="office-accessibility-description" id={descriptionId}>{room.role}. {room.detail}. {room.state}. {room.count}.</span>
    </button>
  );
}

export function OfficeBuilding({ rooms, onEnter }: { rooms: OfficeRoom[]; onEnter: (id: RoomId) => void }) {
  const roomsById = new Map(rooms.map((room) => [room.id, room]));
  return (
    <section className="office-building" aria-label="Oakspan agency building. Choose a room to open its workspace.">
      <div className="office-rooftop" aria-hidden="true">
        <span className="office-roof-antenna" />
        <span className="office-roof-sign">OAKSPAN <span>FIELD OFFICE</span></span>
        <span className="office-roof-vent"><i /><i /><i /></span>
      </div>
      <div className="office-structure">
        {floors.map((floor) => (
          <section className="office-floor" key={floor.level} aria-label={floor.name}>
            <div className="office-floor-marker" aria-hidden="true"><span>{floor.level}</span><i /><i /></div>
            <div className="office-floor-rooms">
              {floor.rooms.map((id) => {
                const room = roomsById.get(id);
                return room ? <Room key={id} room={room} onEnter={onEnter} /> : null;
              })}
            </div>
          </section>
        ))}
      </div>
      <div className="office-foundation" aria-hidden="true"><span />Durham, NC<span /></div>
    </section>
  );
}
