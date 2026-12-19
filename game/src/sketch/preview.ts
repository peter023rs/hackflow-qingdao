import { openGuide } from './guide'
const query = new URLSearchParams(location.search)
const topic = query.get('topic')
openGuide(
  topic === 'science' || topic === 'citations' ? topic : 'privacy',
  query.get('lang') === 'zh' ? 'zh' : 'en',
  true,
)
