import { Link } from 'react-router-dom';
import { Button } from '../components/ui/button';

export function NotFound() {
  return <section className="empty-state panel"><h1>This page isn’t in the workspace.</h1><p>The case or address could not be found.</p><Button asChild><Link to="/cases">Back to cases</Link></Button></section>;
}
