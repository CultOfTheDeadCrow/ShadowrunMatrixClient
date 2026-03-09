import { format, isToday, isYesterday } from 'date-fns'

interface DateSeparatorProps {
  date: Date
}

export function DateSeparator({ date }: DateSeparatorProps) {
  let dateLabel: string

  if (isToday(date)) {
    dateLabel = 'Today'
  } else if (isYesterday(date)) {
    dateLabel = 'Yesterday'
  } else {
    dateLabel = format(date, 'MMM d, yyyy')
  }

  return (
    <div className="date-separator">
      <div className="separator-line"></div>
      <span className="separator-text">{dateLabel}</span>
      <div className="separator-line"></div>
    </div>
  )
}
