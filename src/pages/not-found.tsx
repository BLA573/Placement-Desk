import { Link } from 'react-router-dom';
import { Button } from '../components/ui/button';

export function NotFound() {
  return <section className="empty-state panel"><h1>Page not found</h1><p>The placement or address could not be found.</p><Button asChild><Link to="/cases">Back to work list</Link></Button></section>;
}
