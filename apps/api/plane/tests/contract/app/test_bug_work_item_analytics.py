# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

import pytest
from rest_framework import status

from plane.db.models import Issue, IssueLabel, Label, Project, ProjectMember, State


@pytest.mark.contract
@pytest.mark.django_db
@pytest.mark.parametrize(
    "included,excluded,expected",
    [
        ([], [], {"high": 1, "low": 1}),
        (["todo"], [], {"high": 1}),
        (["todo", "done"], [], {"high": 1, "low": 1}),
        ([], ["done"], {"high": 1}),
        (["todo", "done"], ["done"], {"high": 1}),
        (["todo"], ["todo"], {}),
        ([], ["todo", "done"], {}),
    ],
)
def test_bug_label_breakdown_only_counts_bug_work_items(
    session_client, workspace, create_user, included, excluded, expected
):
    project = Project.objects.create(
        name="Bug analytics",
        identifier="BUG",
        workspace=workspace,
        created_by=create_user,
    )
    ProjectMember.objects.create(
        workspace=workspace,
        project=project,
        member=create_user,
        role=20,
        is_active=True,
    )
    todo = State.objects.create(name="To Do", group="unstarted", project=project, workspace=workspace)
    done = State.objects.create(name="Done", group="completed", project=project, workspace=workspace)
    bug_label = Label.objects.create(name="Bug", project=project, workspace=workspace)
    feature_label = Label.objects.create(name="Feature", project=project, workspace=workspace)
    bug_issue = Issue.objects.create(
        name="Broken work item",
        project=project,
        workspace=workspace,
        state=todo,
        created_by=create_user,
    )
    feature_issue = Issue.objects.create(
        name="Working work item",
        project=project,
        workspace=workspace,
        state=done,
        created_by=create_user,
    )
    IssueLabel.objects.create(issue=bug_issue, label=bug_label, project=project, workspace=workspace)
    IssueLabel.objects.create(issue=feature_issue, label=feature_label, project=project, workspace=workspace)

    response = session_client.get(
        f"/api/workspaces/{workspace.slug}/advance-analytics-charts/"
        "?type=custom-work-items&x_axis=STATES&label_name=bug"
    )

    assert response.status_code == status.HTTP_200_OK
    assert response.data == {
        "data": [
            {
                "key": todo.id,
                "name": "To Do",
                "count": 1,
            }
        ],
        "schema": {},
    }

    bug_issue.priority = "high"
    bug_issue.save()
    completed_bug = Issue.objects.create(
        name="Fixed bug", project=project, workspace=workspace, state=done,
        priority="low", created_by=create_user,
    )
    IssueLabel.objects.create(issue=completed_bug, label=bug_label, project=project, workspace=workspace)
    states = {"todo": todo.id, "done": done.id}
    response = session_client.get(
        f"/api/workspaces/{workspace.slug}/advance-analytics-charts/",
        {
            "type": "custom-work-items",
            "x_axis": "PRIORITY",
            "label_name": "bug",
            "state_ids": ",".join(str(states[name]) for name in included),
            "exclude_state_ids": ",".join(str(states[name]) for name in excluded),
        },
    )
    assert response.status_code == status.HTTP_200_OK
    assert {datum["key"]: datum["count"] for datum in response.data["data"]} == expected

    invalid_response = session_client.get(
        f"/api/workspaces/{workspace.slug}/advance-analytics-charts/",
        {"type": "custom-work-items", "state_ids": "invalid"},
    )
    assert invalid_response.status_code == status.HTTP_400_BAD_REQUEST
