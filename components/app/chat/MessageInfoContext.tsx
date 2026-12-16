'use client'

import { createContext, useContext, useState, type ReactNode } from 'react'
import type { LocalMessage } from 'stream-chat'

interface MessageInfoContextType {
  infoMessage: LocalMessage | null
  setInfoMessage: (msg: LocalMessage | null) => void
}

const MessageInfoContext = createContext<MessageInfoContextType>({
  infoMessage: null,
  setInfoMessage: () => {},
})

/** Holds the message whose "Message info" (read by / delivered to) panel is open. */
export function MessageInfoProvider({ children }: { children: ReactNode }) {
  const [infoMessage, setInfoMessage] = useState<LocalMessage | null>(null)
  return (
    <MessageInfoContext.Provider value={{ infoMessage, setInfoMessage }}>
      {children}
    </MessageInfoContext.Provider>
  )
}

export function useMessageInfo() {
  return useContext(MessageInfoContext)
}
