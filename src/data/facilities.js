import { Mic, Monitor, Plug, Presentation, Printer, Projector, Snowflake, Speaker, Tv, Video, Wifi, Wrench } from 'lucide-react';

export const FACILITY_INFO = {
  Projector: { icon: Projector, detail: 'HD projector with HDMI and wireless casting' },
  Whiteboard: { icon: Presentation, detail: 'Wall-mounted whiteboard with markers' },
  'Wi-Fi': { icon: Wifi, detail: 'High-speed campus Wi-Fi' },
  AC: { icon: Snowflake, detail: 'Air conditioning with individual control' },
  'Sound System': { icon: Speaker, detail: 'Ceiling speakers with mixer' },
  Microphone: { icon: Mic, detail: 'Wireless handheld and lapel microphones' },
  'Video Conferencing': { icon: Video, detail: 'Conference camera and speakerphone' },
  'Smart TV': { icon: Tv, detail: 'Large wall display with screen mirroring' },
  Computers: { icon: Monitor, detail: 'Workstations with dual monitors' },
  Printer: { icon: Printer, detail: 'Shared network printer' },
  'Power Outlets': { icon: Plug, detail: 'Power outlets at every seat' },
};

export const facilityInfo = (name) => FACILITY_INFO[name] ?? { icon: Wrench, detail: name };
