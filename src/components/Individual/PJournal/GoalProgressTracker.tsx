import { useState, useEffect } from 'react';
import axios from 'axios';
import { useUser } from '@auth0/nextjs-auth0/client';
import { Table, Select } from 'antd';

const { Option } = Select;

interface Goal {
  id: string;
  title: string;
  status: string;
  priority: string;
  deadline: string;
}

export default function GoalProgressTracker() {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [totalGoals, setTotalGoals] = useState<number>(0);
  const { user } = useUser();

  useEffect(() => {
    const fetchGoals = async () => {
      if (!user) return;
      setIsLoading(true);
      try {
        const response = await axios.get(
          `/api/goals?userSub=${user.sub}&page=${currentPage}&pageSize=${pageSize}`
        );
        if (response.status === 200) {
          setGoals(response.data.goals);
          setTotalGoals(response.data.totalGoals);
        } else {
          console.error('Failed to fetch goals');
        }
      } catch (error) {
        console.error('Error fetching goals:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchGoals();
  }, [user, currentPage, pageSize, statusFilter]);

  const handlePageChange = (page: number, pageSize?: number) => {
    setCurrentPage(page);
    if (pageSize) {
      setPageSize(pageSize);
    }
  };

  const filteredGoals = goals.filter((goal) => {
    // Apply status filter
    if (statusFilter && goal.status !== statusFilter) {
      return false;
    }
    return true;
  });

  const columns = [
    {
      title: 'Title',
      dataIndex: 'title',
      key: 'title',
      width: '20%',
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      width: '20%',
    },
    {
      title: 'Priority',
      dataIndex: 'priority',
      key: 'priority',
      width: '20%',
    },
    {
      title: 'Deadline',
      dataIndex: 'deadline',
      key: 'deadline',
      width: '20%',
    },
  ];

  return (
    <div className="p-4 font-body">
      <h2 className="text-3xl font-bold font-heading mb-4">
        Track Goal Progress by Status
      </h2>
      <div className="flex items-center mb-4">
        <label htmlFor="status" className="mr-2">
          Status:
        </label>
        <Select
          id="status"
          value={statusFilter}
          onChange={(value: string) => setStatusFilter(value)}
          className="w-40"
        >
          <Option value="">All</Option>
          <Option value="ongoing">Ongoing</Option>
          <Option value="completed">Completed</Option>
          <Option value="pending">Pending</Option>
        </Select>
      </div>
      <div style={{ maxWidth: '100%', overflowX: 'auto' }}>
        <Table
          columns={columns}
          dataSource={filteredGoals}
          loading={isLoading}
          pagination={{
            current: currentPage,
            pageSize: pageSize,
            total: totalGoals,
            onChange: handlePageChange,
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (total: number, range: [number, number]) =>
              `Total ${total} goals`,
          }}
        />
      </div>
    </div>
  );
}
