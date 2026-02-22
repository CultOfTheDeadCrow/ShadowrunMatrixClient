import { format } from 'date-fns'
import Markdown from 'react-markdown'

interface ThreadReplyProps {
  author: string
  timestamp: number
  body: string
}

export function ThreadReply({ author, timestamp, body }: ThreadReplyProps) {
  const formattedTime = format(new Date(timestamp), 'MMM d, HH:mm')

  return (
    <div className="thread-reply">
      <div className="thread-reply-meta">
        {author} · {formattedTime}
      </div>
      <div className="thread-reply-body">
        <Markdown>{body}</Markdown>
      </div>
    </div>
  )
}
