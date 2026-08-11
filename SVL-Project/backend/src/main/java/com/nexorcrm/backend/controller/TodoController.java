package com.nexorcrm.backend.controller;

import com.nexorcrm.backend.dto.TodoReportResponse;
import com.nexorcrm.backend.entity.Todo;
import com.nexorcrm.backend.entity.User;
import com.nexorcrm.backend.repo.TodoRepository;
import com.nexorcrm.backend.repo.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/todos")
public class TodoController {

    private final TodoRepository todoRepository;
    private final UserRepository userRepository;
    private final com.nexorcrm.backend.service.SystemNotificationService notificationService;

    public TodoController(TodoRepository todoRepository, UserRepository userRepository, com.nexorcrm.backend.service.SystemNotificationService notificationService) {
        this.todoRepository = todoRepository;
        this.userRepository = userRepository;
        this.notificationService = notificationService;
    }

    private User getActor(Authentication authentication) {
        if (authentication == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        }
        String principal = authentication.getName();
        return principal.contains("@")
                ? userRepository.findByEmailAndIsDeletedFalse(principal.trim().toLowerCase())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED))
                : userRepository.findByUsernameAndIsDeletedFalse(principal.trim())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
    }

    @GetMapping
    public List<Todo> list(Authentication authentication) {
        User actor = getActor(authentication);
        return todoRepository.findByUserIdOrderByCreatedAtDesc(actor.getId());
    }

    // Org-wide view for the Task Report page — unlike list() above, this is not
    // scoped to the caller's own tasks, so it's gated to staff roles that should
    // see everyone's tasks rather than the general "any authenticated user" access
    // the personal todo list endpoints get.
    @GetMapping("/report")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN','MANAGER','TEAM_LEAD')")
    public List<TodoReportResponse> report() {
        List<Todo> todos = todoRepository.findAllByOrderByCreatedAtDesc();
        List<Long> userIds = todos.stream().map(Todo::getUserId).distinct().collect(Collectors.toList());
        Map<Long, User> usersById = userRepository.findAllById(userIds).stream()
                .collect(Collectors.toMap(User::getId, u -> u));

        return todos.stream().map(todo -> {
            TodoReportResponse dto = new TodoReportResponse();
            dto.setId(todo.getId());
            dto.setTitle(todo.getTitle());
            dto.setIsCompleted(todo.getIsCompleted());
            dto.setPriority(todo.getPriority());
            dto.setDueDate(todo.getDueDate());
            dto.setCreatedAt(todo.getCreatedAt());
            dto.setUserId(todo.getUserId());

            User assignee = usersById.get(todo.getUserId());
            String name = "Unknown";
            if (assignee != null) {
                String first = assignee.getFirstName();
                String last = assignee.getLastName();
                if (first != null && !first.isBlank()) {
                    name = last != null && !last.isBlank() ? first + " " + last : first;
                } else if (assignee.getUsername() != null) {
                    name = assignee.getUsername();
                }
            }
            dto.setAssigneeName(name);
            return dto;
        }).collect(Collectors.toList());
    }

    @PostMapping
    public Todo create(@RequestBody Todo request, Authentication authentication) {
        User actor = getActor(authentication);
        Todo todo = new Todo();
        todo.setTitle(request.getTitle());
        todo.setIsCompleted(request.getIsCompleted() != null && request.getIsCompleted());
        todo.setPriority(request.getPriority());
        todo.setDueDate(request.getDueDate());
        todo.setUserId(actor.getId());
        Todo saved = todoRepository.save(todo);
        notificationService.createNotification(actor.getId(), "New Task Created", "Task added: " + saved.getTitle(), "/tasks");
        return saved;
    }

    @PutMapping("/{id}")
    public Todo update(@PathVariable("id") Long id, @RequestBody Todo request, Authentication authentication) {
        User actor = getActor(authentication);
        Todo todo = todoRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Todo not found"));
        if (!todo.getUserId().equals(actor.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        if (request.getTitle() != null) todo.setTitle(request.getTitle());
        if (request.getIsCompleted() != null) todo.setIsCompleted(request.getIsCompleted());
        if (request.getPriority() != null) todo.setPriority(request.getPriority());
        if (request.getDueDate() != null) todo.setDueDate(request.getDueDate());
        return todoRepository.save(todo);
    }

    @DeleteMapping("/{id}")
    public void delete(@PathVariable("id") Long id, Authentication authentication) {
        User actor = getActor(authentication);
        Todo todo = todoRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Todo not found"));
        if (!todo.getUserId().equals(actor.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        todoRepository.delete(todo);
    }
}
