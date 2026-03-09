import { format } from 'date-fns'
import Markdown from 'react-markdown'

interface ThreadPostProps {
  author: string
  timestamp: number
  body: string
}

export function ThreadPost({ author, timestamp, body }: ThreadPostProps) {
  const formattedTime = format(new Date(timestamp), 'MMM d, HH:mm')

  return (
    <div className="thread-original-post">
      <div className="thread-op-meta">
        {author} · {formattedTime}
      </div>
      <div className="thread-op-body">
        <Markdown>{body}</Markdown>
      </div>
    </div>
  )
}
