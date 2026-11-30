import PageTransition from '../components/PageTransition.jsx';
import { Button, SectionHeading } from '../components/ui/index.js';

export default function NotFound() {
  return (
    <PageTransition>
      <SectionHeading as="h1" title="Page not found" subtitle="This page doesn't exist or has been moved." />
      <Button to="/" className="mt-8">Return to command</Button>
    </PageTransition>
  );
}
