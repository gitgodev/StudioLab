import type { MidiDeviceInfo } from '../types';

export interface MidiNoteEvent {
  pitch: number;
  velocity: number;
  on: boolean;
  inputId: string;
  inputName: string;
}

/** Thin Web MIDI wrapper: listens to every connected input and forwards note on/off. */
class MidiInputManager {
  private access: MIDIAccess | null = null;
  private devices: MidiDeviceInfo[] = [];

  onNote: ((event: MidiNoteEvent) => void) | null = null;
  onDevices: ((devices: MidiDeviceInfo[]) => void) | null = null;

  get supported(): boolean {
    return (
      typeof navigator !== 'undefined' &&
      typeof navigator.requestMIDIAccess === 'function'
    );
  }

  get currentDevices(): MidiDeviceInfo[] {
    return this.devices;
  }

  async enable(): Promise<MidiDeviceInfo[]> {
    if (!this.supported) {
      throw new Error(
        'Web MIDI is not supported in this browser. Try Chrome or Edge, or use Musical Typing.',
      );
    }
    if (!this.access) {
      try {
        this.access = await navigator.requestMIDIAccess({ sysex: false });
      } catch {
        throw new Error('MIDI access was denied or no MIDI device is available.');
      }
      this.access.onstatechange = () => this.attachInputs();
    }
    this.attachInputs();
    return this.devices;
  }

  private attachInputs(): void {
    if (!this.access) return;
    const devices: MidiDeviceInfo[] = [];
    this.access.inputs.forEach((input) => {
      const id = input.id;
      const name = input.name || 'MIDI Input';
      devices.push({ id, name, manufacturer: input.manufacturer || '' });
      input.onmidimessage = (event) => {
        if (event.data) this.handleMessage(id, name, event.data);
      };
    });
    this.devices = devices;
    this.onDevices?.(devices);
  }

  private handleMessage(inputId: string, inputName: string, data: Uint8Array): void {
    if (!data || data.length < 2) return;
    const status = data[0] & 0xf0;
    const pitch = data[1];
    if (status === 0x90 && data.length >= 3) {
      if (data[2] > 0) {
        this.onNote?.({
          pitch,
          velocity: data[2],
          on: true,
          inputId,
          inputName,
        });
      } else {
        this.onNote?.({ pitch, velocity: 0, on: false, inputId, inputName });
      }
    } else if (status === 0x80) {
      this.onNote?.({ pitch, velocity: 0, on: false, inputId, inputName });
    }
  }
}

export const midiInput = new MidiInputManager();

/** Ableton/BandLab-style computer keyboard note layout (physical key codes). */
export const MUSICAL_TYPING_OFFSETS: Record<string, number> = {
  KeyA: 0,
  KeyW: 1,
  KeyS: 2,
  KeyE: 3,
  KeyD: 4,
  KeyF: 5,
  KeyT: 6,
  KeyG: 7,
  KeyY: 8,
  KeyH: 9,
  KeyU: 10,
  KeyJ: 11,
  KeyK: 12,
  KeyO: 13,
  KeyL: 14,
  KeyP: 15,
  Semicolon: 16,
  Quote: 17,
};
