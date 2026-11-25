import type { GetServerSideProps } from 'next';

// The profile is a view inside the app shell, so it shares navigation and works in the demo.
export default function Profile() {
  return null;
}
export const getServerSideProps: GetServerSideProps = async () => ({
  redirect: { destination: '/?view=profile', permanent: false },
});
