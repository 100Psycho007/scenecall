import { Participant, UserRole } from '../shared/types.js';

export interface Room {
  id: string;
  name: string;
  hostId: string;
  createdAt: number;
  participants: Map<string, Participant>;
  activeTakeId?: string;
}

export class RoomManager {
  private rooms: Map<string, Room> = new Map();

  createRoom(roomId: string, name: string, hostId: string): Room {
    const room: Room = {
      id: roomId,
      name,
      hostId,
      createdAt: Date.now(),
      participants: new Map()
    };
    this.rooms.set(roomId, room);
    return room;
  }

  getRoom(roomId: string): Room | undefined {
    return this.rooms.get(roomId);
  }

  getOrCreateRoom(roomId: string, name: string, hostId: string): Room {
    const existing = this.rooms.get(roomId);
    if (existing) return existing;
    return this.createRoom(roomId, name, hostId);
  }

  addParticipant(roomId: string, participant: Participant): boolean {
    const room = this.rooms.get(roomId);
    if (!room) return false;
    room.participants.set(participant.id, participant);
    return true;
  }

  removeParticipant(roomId: string, participantId: string): boolean {
    const room = this.rooms.get(roomId);
    if (!room) return false;
    const deleted = room.participants.delete(participantId);
    if (room.participants.size === 0) {
      // Room empty, clean up after grace period
      this.rooms.delete(roomId);
    }
    return deleted;
  }

  getParticipants(roomId: string, includeObservers: boolean = true): Participant[] {
    const room = this.rooms.get(roomId);
    if (!room) return [];
    const list = Array.from(room.participants.values());
    if (includeObservers) {
      return list;
    }
    // Filter out private observers for on-camera actor grid
    return list.filter(p => !p.isObserver);
  }

  updateParticipantState(roomId: string, participantId: string, updates: Partial<Participant>): Participant | undefined {
    const room = this.rooms.get(roomId);
    if (!room) return undefined;
    const participant = room.participants.get(participantId);
    if (!participant) return undefined;

    Object.assign(participant, updates);
    return participant;
  }
}

export const roomManager = new RoomManager();
