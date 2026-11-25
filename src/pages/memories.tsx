import type { GetServerSideProps } from 'next';

// Memories is a view inside the app shell, so it shares navigation and works in the demo.
export default function Memories() {
  return null;
}
export const getServerSideProps: GetServerSideProps = async () => ({
  redirect: { destination: '/?view=memories', permanent: false },
});
