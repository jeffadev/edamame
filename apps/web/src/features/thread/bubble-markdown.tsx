import { cn } from "cn"
import { memo } from "react"
import ReactMarkdown, { type Components } from "react-markdown"
import remarkGfm from "remark-gfm"

const PLUGINS = [remarkGfm]

function ExternalLink({
  href,
  children,
}: {
  href?: string
  children?: React.ReactNode
}) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}

const COMPONENTS: Components = {
  a: ({ href, children }) => (
    <ExternalLink href={href}>{children}</ExternalLink>
  ),
  // Never load remote images on their own: fetching one tells its host you
  // read this. Peas send real pictures as attachments.
  img: ({ src, alt }) => (
    <ExternalLink href={src}>{alt === "" ? src : alt}</ExternalLink>
  ),
  table: ({ children }) => (
    <div className="scroll-x">
      <table>{children}</table>
    </div>
  ),
}

interface BubbleMarkdownProps {
  text: string
  isUser: boolean
}

/** Light markdown, set like a text message rather than a document. */
export const BubbleMarkdown = memo(function BubbleMarkdown({
  text,
  isUser,
}: BubbleMarkdownProps) {
  return (
    <div className={cn("bubble-text", isUser && "bubble-text-user")}>
      <ReactMarkdown remarkPlugins={PLUGINS} components={COMPONENTS}>
        {text}
      </ReactMarkdown>
    </div>
  )
})
