import { useEffect, useRef } from 'react';
import { io, type Socket } from 'socket.io-client';
import { socketUrl } from './config';
import { getSession } from './session';

/** Opens a socket with the session token for as long as the component is mounted; `handlers` maps event → callback. */
export function useSocket(handlers: Record<string, (...args: any[]) => void>, enabled = true) {
  const ref = useRef(handlers);
  ref.current = handlers;
  const events = Object.keys(handlers).join(',');

  useEffect(() => {
    const { token } = getSession();
    if (!enabled || !token) return undefined;
    const socket: Socket = io(socketUrl(), { auth: { token }, transports: ['websocket'] });
    events.split(',').filter(Boolean).forEach((ev) => socket.on(ev, (...args) => ref.current[ev]?.(...args)));
    return () => { socket.disconnect(); };
  }, [enabled, events]);
}
